import { randomInt } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { writeAudit } from '../../lib/audit.js';
import { notifyUser } from '../../lib/notify.js';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import type { Realtime } from '../../plugins/realtime.js';
import { numSetting, SETTINGS } from '../../lib/settings.js';
import { pageMeta, skipTake, type PaginationQuery } from '../../lib/schemas.js';
import type { Actor } from '../users/service.js';
import type { AdminListQuery, CreateBody, MineQuery } from './schema.js';
import { appNow, appNowMs } from '../../lib/clock.js';

const MIN = 60_000;
export const MAX_UPCOMING = 5;
export const MAX_DAYS_AHEAD = 30;
const PAST_GRACE_MIN = 5;
const WIB_OFFSET_MS = 7 * 3_600_000;

export const resInclude = { room: { select: { id: true, number: true, name: true, floor: true, building: { select: { id: true, name: true, code: true } } } }, user: { select: { id: true, name: true } } } satisfies Prisma.ReservationInclude;
export type ResRow = Prisma.ReservationGetPayload<{ include: typeof resInclude }>;

export function toDto(r: ResRow, openMinutes: number, withUser = false) {
  return {
    id: r.id, code: r.code, kind: r.kind, status: r.status, room: r.room,
    startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), purpose: r.purpose,
    checkedInAt: r.checkedInAt?.toISOString() ?? null, checkedOutAt: r.checkedOutAt?.toISOString() ?? null,
    checkInVerified: r.checkInVerified, autoCheckedOut: r.autoCheckedOut, cancelledAt: r.cancelledAt?.toISOString() ?? null,
    checkInOpensAt: new Date(r.startsAt.getTime() - openMinutes * MIN).toISOString(), createdAt: r.createdAt.toISOString(),
    ...(withUser && { user: r.user }),
  };
}

/** Kode tampilan MR-xxxxx unik. */
export async function newReservationCode(db: Prisma.TransactionClient | PrismaClient): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = `MR-${randomInt(10000, 100000)}`;
    if (!(await db.reservation.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  return `MR-${appNowMs().toString(36).toUpperCase()}`;
}

/** Penghalang waktu terdekat di ruangan (reservasi aktif lain + event kalender) yang beririsan dengan [from, to). */
export async function findBlock(db: Prisma.TransactionClient | PrismaClient, roomId: string, from: Date, to: Date, ignoreId?: string) {
  const [res, cal] = await Promise.all([
    db.reservation.findFirst({ where: { roomId, ...(ignoreId && { id: { not: ignoreId } }), status: { in: ['CONFIRMED', 'CHECKED_IN'] }, startsAt: { lt: to }, endsAt: { gt: from } }, orderBy: { startsAt: 'asc' }, select: { startsAt: true } }),
    db.calendarEvent.findFirst({ where: { roomId, startsAt: { lt: to }, endsAt: { gt: from } }, orderBy: { startsAt: 'asc' }, select: { startsAt: true } }),
  ]);
  const cands = [res && { at: res.startsAt, source: 'RESERVATION' as const }, cal && { at: cal.startsAt, source: 'CALENDAR' as const }].filter(Boolean) as { at: Date; source: 'RESERVATION' | 'CALENDAR' }[];
  return cands.sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null;
}

/** Awal hari WIB (UTC+7) untuk tanggal YYYY-MM-DD. */
export const wibDayStart = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - WIB_OFFSET_MS);

export class ReservationService {
  constructor(private readonly prisma: PrismaClient, private readonly rt: Realtime) {}

  readonly openMinutes = () => numSetting(this.prisma, ...SETTINGS.openMinutesBefore);
  readonly maxDuration = () => numSetting(this.prisma, ...SETTINGS.maxDurationMinutes);

  async create(userId: string, body: z.infer<typeof CreateBody>) {
    const now = appNow();
    const start = new Date(body.startsAt);
    const [open, maxDur] = await Promise.all([this.openMinutes(), this.maxDuration()]);
    if (start.getTime() < now.getTime() - PAST_GRACE_MIN * MIN) throw new AppError(400, 'START_IN_PAST', 'Waktu mulai sudah lewat.', [{ path: 'startsAt', message: 'Sudah lewat' }]);
    if (start.getTime() > now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * MIN) throw new AppError(400, 'START_TOO_FAR', `Booking maksimal ${MAX_DAYS_AHEAD} hari ke depan.`, [{ path: 'startsAt', message: 'Terlalu jauh' }]);
    if (body.durationMinutes > maxDur) throw new AppError(400, 'DURATION_TOO_LONG', `Durasi maksimal ${maxDur} menit.`, [{ path: 'durationMinutes', message: `Maks ${maxDur} menit` }]);
    const end = new Date(start.getTime() + body.durationMinutes * MIN);

    const created = await this.prisma.$transaction(async (tx) => {
      const room = await tx.room.findFirst({ where: { id: body.roomId, deletedAt: null, isActive: true }, select: { id: true } });
      if (!room) throw notFound('Ruangan');
      const mine = await tx.reservation.findFirst({ where: { userId, status: { in: ['CONFIRMED', 'CHECKED_IN'] }, startsAt: { lt: end }, endsAt: { gt: start } }, select: { code: true } });
      if (mine) throw conflict('USER_OVERLAP', `Anda sudah punya pemesanan/check-in pada waktu itu (${mine.code}).`);
      const upcoming = await tx.reservation.count({ where: { userId, status: 'CONFIRMED', endsAt: { gt: now } } });
      if (upcoming >= MAX_UPCOMING) throw conflict('BOOKING_LIMIT', `Maksimal ${MAX_UPCOMING} pemesanan mendatang sekaligus.`);
      const block = await findBlock(tx, body.roomId, start, end);
      if (block?.source === 'CALENDAR') throw conflict('CALENDAR_CONFLICT', 'Ruangan dipakai jadwal kalender pada waktu itu.');
      if (block) throw conflict('SLOT_TAKEN', 'Slot waktu ini sudah dipesan. Pilih waktu lain.');
      return tx.reservation.create({ data: { code: await newReservationCode(tx), roomId: body.roomId, userId, kind: 'BOOKING', startsAt: start, endsAt: end, purpose: body.purpose ?? null }, include: resInclude });
    });
    if (start.getTime() <= now.getTime()) void this.rt.roomChanged(created.roomId);
    return toDto(created, open);
  }

  async mine(userId: string, q: z.infer<typeof MineQuery>) {
    const now = appNow();
    const where: Prisma.ReservationWhereInput =
      q.tab === 'active' ? { userId, status: 'CHECKED_IN', endsAt: { gt: now } }
      : q.tab === 'upcoming' ? { userId, status: 'CONFIRMED', endsAt: { gt: now } }
      : { userId, OR: [{ status: { in: ['COMPLETED', 'CANCELLED', 'NO_SHOW'] } }, { status: 'CHECKED_IN', endsAt: { lte: now } }, { status: 'CONFIRMED', endsAt: { lte: now } }] };
    const [rows, total, open] = await Promise.all([
      this.prisma.reservation.findMany({ where, include: resInclude, orderBy: [{ startsAt: q.tab === 'upcoming' ? 'asc' : 'desc' }, { id: 'asc' }], ...skipTake(q) }),
      this.prisma.reservation.count({ where }),
      this.openMinutes(),
    ]);
    return { data: rows.map((r) => toDto(r, open)), meta: pageMeta(q, total) };
  }

  async getOne(id: string, viewer: { id: string; role: 'STUDENT' | 'ADMIN' }) {
    const r = await this.prisma.reservation.findFirst({ where: { id, ...(viewer.role === 'ADMIN' ? {} : { userId: viewer.id }) }, include: resInclude });
    if (!r) throw notFound('Pemesanan');
    return toDto(r, await this.openMinutes(), viewer.role === 'ADMIN');
  }

  /** Pemilik membatalkan (hanya yang belum check-in); admin boleh membatalkan siapa pun (A-2 override, tercatat di audit). */
  async cancel(id: string, viewer: { id: string; role: 'STUDENT' | 'ADMIN' }, ip?: string, reason?: string) {
    const admin = viewer.role === 'ADMIN';
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.reservation.findFirst({ where: { id, ...(admin ? {} : { userId: viewer.id }) }, include: resInclude });
      if (!r) throw notFound('Pemesanan');
      if (r.status === 'CANCELLED') throw conflict('ALREADY_CANCELLED', 'Pemesanan sudah dibatalkan.');
      if (r.status === 'CHECKED_IN' && !admin) throw conflict('ALREADY_CHECKED_IN', 'Sudah check-in; gunakan Check Out.');
      if (r.status !== 'CONFIRMED' && r.status !== 'CHECKED_IN') throw conflict('NOT_CANCELLABLE', 'Pemesanan ini sudah selesai dan tidak dapat dibatalkan.');
      const now = appNow();
      const u = await tx.reservation.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: now, cancelledById: viewer.id }, include: resInclude });
      if (admin) await writeAudit(tx, { actorId: viewer.id, action: 'reservation.cancel', entityType: 'Reservation', entityId: id, before: { status: r.status, code: r.code, userId: r.userId }, after: { status: 'CANCELLED', reason: reason ?? null }, ip });
      return u;
    });
    void this.rt.roomChanged(row.roomId);
    if (admin && row.userId !== viewer.id) {
      await notifyUser(this.prisma, this.rt, row.userId, { type: 'SYSTEM', title: 'Pemesanan dibatalkan admin', body: `Pemesanan ${row.code} untuk ${row.room.building.code} ${row.room.number} dibatalkan admin.${reason ? ` Alasan: ${reason}` : ''}`, data: { reservationId: row.id, code: row.code } });
    }
    return { reservation: toDto(row, await this.openMinutes(), admin) };
  }

  async availability(roomId: string, date: string) {
    const room = await this.prisma.room.findFirst({ where: { id: roomId, deletedAt: null, isActive: true }, select: { id: true } });
    if (!room) throw notFound('Ruangan');
    const from = wibDayStart(date);
    if (Number.isNaN(from.getTime())) throw new AppError(400, 'VALIDATION_ERROR', 'Tanggal tidak valid.', [{ path: 'date', message: 'Tanggal tidak valid' }]);
    const to = new Date(from.getTime() + 24 * 3_600_000);
    const [res, cal, open, maxDur] = await Promise.all([
      this.prisma.reservation.findMany({ where: { roomId, status: { in: ['CONFIRMED', 'CHECKED_IN'] }, startsAt: { lt: to }, endsAt: { gt: from } }, select: { startsAt: true, endsAt: true, status: true } }),
      this.prisma.calendarEvent.findMany({ where: { roomId, startsAt: { lt: to }, endsAt: { gt: from } }, select: { startsAt: true, endsAt: true } }),
      this.openMinutes(), this.maxDuration(),
    ]);
    const busy = [
      ...res.map((r) => ({ startsAt: r.startsAt, endsAt: r.endsAt, source: (r.status === 'CHECKED_IN' ? 'CHECKIN' : 'RESERVATION') as 'CHECKIN' | 'RESERVATION' | 'CALENDAR' })),
      ...cal.map((c) => ({ startsAt: c.startsAt, endsAt: c.endsAt, source: 'CALENDAR' as const })),
    ].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    return { roomId, date, busy: busy.map((b) => ({ ...b, startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString() })), maxDurationMinutes: maxDur, checkInOpensMinutesBefore: open };
  }

  async adminList(q: z.infer<typeof AdminListQuery>) {
    const where: Prisma.ReservationWhereInput = {
      ...(q.roomId && { roomId: q.roomId }), ...(q.userId && { userId: q.userId }), ...(q.status && { status: q.status }),
      ...(q.from && { endsAt: { gt: new Date(q.from) } }), ...(q.to && { startsAt: { lt: new Date(q.to) } }),
    };
    const [rows, total, open] = await Promise.all([
      this.prisma.reservation.findMany({ where, include: resInclude, orderBy: [{ startsAt: 'desc' }, { id: 'asc' }], ...skipTake(q) }),
      this.prisma.reservation.count({ where }), this.openMinutes(),
    ]);
    return { data: rows.map((r) => toDto(r, open, true)), meta: pageMeta(q as PaginationQuery, total) };
  }
}
export type { Actor };
