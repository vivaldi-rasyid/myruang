import type { Prisma, PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { writeAudit } from '../../lib/audit.js';
import { AppError, notFound } from '../../lib/errors.js';
import { encryptSecret } from '../../lib/crypto.js';
import type { Realtime } from '../../plugins/realtime.js';
import { wibDayStart } from '../reservations/service.js';
import type { Actor } from '../users/service.js';
import type { CreateBody, DayQuery, MappingBody, UpdateBody } from './schema.js';
import { syncCalendar } from './sync.js';
import { appNow } from '../../lib/clock.js';

const DAY = 86_400_000;
const calInclude = { mappings: { include: { room: { select: { id: true, number: true, building: { select: { code: true } } } } } }, _count: { select: { events: true } } } satisfies Prisma.CalendarConfigInclude;
type CalRow = Prisma.CalendarConfigGetPayload<{ include: typeof calInclude }>;

export const calendarDto = (c: CalRow) => ({
  id: c.id, provider: c.provider, externalId: c.externalId, name: c.name, accountEmail: c.accountEmail, syncEnabled: c.syncEnabled,
  syncIntervalMin: c.syncIntervalMin, syncStatus: c.syncStatus, lastSyncAt: c.lastSyncAt?.toISOString() ?? null, lastError: c.lastError,
  hasCredentials: !!c.credentialsEnc, rooms: c.mappings.map((m) => ({ id: m.room.id, number: m.room.number, buildingCode: m.room.building.code })), eventCount: c._count.events,
});
const snap = (c: { provider: string; externalId: string; name: string; syncEnabled: boolean; syncIntervalMin: number }) => ({ provider: c.provider, externalId: c.externalId, name: c.name, syncEnabled: c.syncEnabled, syncIntervalMin: c.syncIntervalMin });

/** FR-U06 admin: koneksi kalender & pemetaan kalender→ruangan (A-17). */
export class CalendarAdminService {
  constructor(private readonly prisma: PrismaClient, private readonly rt: Realtime) {}
  private async load(id: string, db: Prisma.TransactionClient | PrismaClient = this.prisma) {
    const c = await db.calendarConfig.findUnique({ where: { id }, include: calInclude });
    if (!c) throw notFound('Kalender');
    return c;
  }
  private async assertRooms(db: Prisma.TransactionClient | PrismaClient, ids: string[]) {
    const uniq = [...new Set(ids)];
    if (uniq.length && (await db.room.count({ where: { id: { in: uniq }, deletedAt: null } })) !== uniq.length) throw new AppError(400, 'ROOM_NOT_FOUND', 'Ada ruangan yang tidak ditemukan.', [{ path: 'roomIds', message: 'Ruangan tidak ada' }]);
    return uniq;
  }

  async list() { return { data: (await this.prisma.calendarConfig.findMany({ include: calInclude, orderBy: [{ name: 'asc' }, { id: 'asc' }] })).map(calendarDto) }; }
  async getOne(id: string) { return calendarDto(await this.load(id)); }

  async create(b: z.infer<typeof CreateBody>, actor: Actor) {
    if (b.provider === 'GOOGLE' && !b.refreshToken) throw new AppError(400, 'VALIDATION_ERROR', 'Kalender Google memerlukan refresh token.', [{ path: 'refreshToken', message: 'Wajib untuk GOOGLE' }]);
    const id = await this.prisma.$transaction(async (tx) => {
      const rooms = await this.assertRooms(tx, b.roomIds);
      const c = await tx.calendarConfig.create({ data: {
        provider: b.provider, externalId: b.externalId, name: b.name, accountEmail: b.accountEmail, syncIntervalMin: b.syncIntervalMin,
        credentialsEnc: b.refreshToken ? encryptSecret(JSON.stringify({ refreshToken: b.refreshToken })) : null,
        mappings: { create: rooms.map((roomId) => ({ roomId })) },
      } });
      await writeAudit(tx, { actorId: actor.id, action: 'calendar.create', entityType: 'CalendarConfig', entityId: c.id, after: { ...snap(c), rooms: rooms.length, hasCredentials: !!b.refreshToken }, ip: actor.ip });
      return c.id;
    });
    return this.getOne(id);
  }

  async update(id: string, b: z.infer<typeof UpdateBody>, actor: Actor) {
    await this.prisma.$transaction(async (tx) => {
      const before = await this.load(id, tx);
      const { refreshToken, ...rest } = b;
      const after = await tx.calendarConfig.update({ where: { id }, data: { ...rest, ...(refreshToken && { credentialsEnc: encryptSecret(JSON.stringify({ refreshToken })) }), ...(b.syncEnabled === false ? { syncStatus: 'DISABLED' } : b.syncEnabled === true && before.syncStatus === 'DISABLED' ? { syncStatus: 'OK' } : {}) } });
      await writeAudit(tx, { actorId: actor.id, action: 'calendar.update', entityType: 'CalendarConfig', entityId: id, before: snap(before), after: { ...snap(after), credentialsChanged: !!refreshToken }, ip: actor.ip });
    });
    return this.getOne(id);
  }

  async setMappings(id: string, b: z.infer<typeof MappingBody>, actor: Actor) {
    const affected = await this.prisma.$transaction(async (tx) => {
      const before = await this.load(id, tx);
      const rooms = await this.assertRooms(tx, b.roomIds);
      await tx.calendarMapping.deleteMany({ where: { calendarId: id } });
      await tx.calendarMapping.createMany({ data: rooms.map((roomId) => ({ calendarId: id, roomId })) });
      await tx.calendarEvent.deleteMany({ where: { calendarId: id, roomId: { notIn: rooms } } }); // ruangan yang dilepas tak lagi terblokir
      await writeAudit(tx, { actorId: actor.id, action: 'calendar.mapping', entityType: 'CalendarConfig', entityId: id, before: { rooms: before.mappings.map((m) => m.roomId) }, after: { rooms }, ip: actor.ip });
      return [...new Set([...before.mappings.map((m) => m.roomId), ...rooms])];
    });
    for (const r of affected) void this.rt.roomChanged(r); // setelah commit
    return this.getOne(id);
  }

  async syncNow(id: string, actor: Actor) {
    await this.load(id);
    const r = await syncCalendar(this.prisma, this.rt, id, appNow(), true);
    await writeAudit(this.prisma, { actorId: actor.id, action: 'calendar.sync', entityType: 'CalendarConfig', entityId: id, after: { ok: r.ok, events: r.events, error: r.error ?? null, skipped: r.skipped ?? null }, ip: actor.ip });
    return { ok: r.ok, events: r.events, ...(r.error && { error: r.error }), ...(r.skipped && { skipped: r.skipped }), calendar: await this.getOne(id) };
  }

  async remove(id: string, actor: Actor) {
    const rooms = await this.prisma.$transaction(async (tx) => {
      const c = await this.load(id, tx);
      await tx.calendarConfig.delete({ where: { id } }); // event & mapping ikut terhapus (cascade)
      await writeAudit(tx, { actorId: actor.id, action: 'calendar.delete', entityType: 'CalendarConfig', entityId: id, before: snap(c), ip: actor.ip });
      return c.mappings.map((m) => m.roomId);
    });
    for (const r of rooms) void this.rt.roomChanged(r);
    return { success: true as const };
  }
}

/** Status kalender untuk klien: fallback + peringatan bila sinkron terakhir gagal (TC-U06). */
export async function calendarState(prisma: PrismaClient) {
  const cals = await prisma.calendarConfig.findMany({ where: { syncEnabled: true }, select: { syncStatus: true, lastSyncAt: true, name: true } });
  if (cals.length === 0) return { state: 'NOT_CONFIGURED' as const, lastSyncAt: null, warning: null };
  const last = cals.map((c) => c.lastSyncAt).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const failed = cals.filter((c) => c.syncStatus === 'FAILED');
  if (failed.length) return { state: 'STALE' as const, lastSyncAt: last?.toISOString() ?? null, warning: `Kalender gagal disinkronkan (${failed.map((c) => c.name).join(', ')}). Menampilkan data terakhir${last ? ` (${last.toISOString()})` : ''}.` };
  return { state: 'OK' as const, lastSyncAt: last?.toISOString() ?? null, warning: null };
}

/** Jadwal gabungan reservasi internal + kalender organisasi untuk satu hari WIB / satu bulan WIB. */
export class ScheduleService {
  constructor(private readonly prisma: PrismaClient) {}

  async day(userId: string, q: z.infer<typeof DayQuery>) {
    const from = wibDayStart(q.date);
    if (Number.isNaN(from.getTime())) throw new AppError(400, 'VALIDATION_ERROR', 'Tanggal tidak valid.', [{ path: 'date', message: 'Tanggal tidak valid' }]);
    const to = new Date(from.getTime() + DAY);
    const roomWhere: Prisma.RoomWhereInput = { deletedAt: null, isActive: true, ...(q.roomId && { id: q.roomId }), ...(q.buildingId && { buildingId: q.buildingId }) };
    const sel = { select: { id: true, number: true, building: { select: { code: true } } } } as const;
    const [res, cal, state] = await Promise.all([
      this.prisma.reservation.findMany({ where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] }, startsAt: { lt: to }, endsAt: { gt: from }, room: roomWhere }, select: { startsAt: true, endsAt: true, status: true, userId: true, room: sel }, take: 500, orderBy: { startsAt: 'asc' } }),
      this.prisma.calendarEvent.findMany({ where: { startsAt: { lt: to }, endsAt: { gt: from }, room: roomWhere }, select: { startsAt: true, endsAt: true, title: true, room: sel }, take: 500, orderBy: { startsAt: 'asc' } }),
      calendarState(this.prisma),
    ]);
    const label = (r: { number: string; building: { code: string } }) => `${r.building.code} ${r.number}`;
    const items = [
      ...res.map((r) => ({ roomId: r.room.id, roomLabel: label(r.room), startsAt: r.startsAt, endsAt: r.endsAt, source: (r.status === 'CHECKED_IN' ? 'CHECKIN' : 'RESERVATION') as 'CHECKIN' | 'RESERVATION' | 'CALENDAR', title: null as string | null, mine: r.userId === userId })),
      ...cal.map((c) => ({ roomId: c.room.id, roomLabel: label(c.room), startsAt: c.startsAt, endsAt: c.endsAt, source: 'CALENDAR' as const, title: c.title as string | null, mine: false })),
    ].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.roomLabel.localeCompare(b.roomLabel));
    return { date: q.date, items: items.map((i) => ({ ...i, startsAt: i.startsAt.toISOString(), endsAt: i.endsAt.toISOString() })), calendar: state };
  }

  /** Titik acara per hari (kalender bulanan P006). */
  async month(userId: string, month: string) {
    const first = wibDayStart(`${month}-01`);
    if (Number.isNaN(first.getTime())) throw new AppError(400, 'VALIDATION_ERROR', 'Bulan tidak valid.', [{ path: 'month', message: 'Bulan tidak valid' }]);
    const [y, m] = month.split('-').map(Number);
    const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const to = new Date(first.getTime() + daysIn * DAY);
    const roomWhere: Prisma.RoomWhereInput = { deletedAt: null, isActive: true };
    const [res, cal, state] = await Promise.all([
      this.prisma.reservation.findMany({ where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] }, startsAt: { lt: to }, endsAt: { gt: first }, room: roomWhere }, select: { startsAt: true, userId: true }, take: 5000 }),
      this.prisma.calendarEvent.findMany({ where: { startsAt: { lt: to }, endsAt: { gt: first }, room: roomWhere }, select: { startsAt: true }, take: 5000 }),
      calendarState(this.prisma),
    ]);
    const days = Array.from({ length: daysIn }, (_, i) => ({ date: `${month}-${String(i + 1).padStart(2, '0')}`, events: 0, mine: 0 }));
    const idx = (d: Date) => Math.min(daysIn - 1, Math.max(0, Math.floor((d.getTime() - first.getTime()) / DAY)));
    for (const r of res) { const d = days[idx(r.startsAt)]; d.events++; if (r.userId === userId) d.mine++; }
    for (const c of cal) days[idx(c.startsAt)].events++;
    return { month, days, calendar: state };
  }
}
