import type { PrismaClient, RoomStatus, StatusSource } from '@prisma/client';
import { appNow } from './clock.js';

/**
 * Status ruangan = FUNGSI TURUNAN (A-8), tidak disimpan di `rooms`.
 * Prioritas: Admin (100) > check-in aktif (80) > manual/crowdsourcing (60, TTL A-5) > reservasi (40) > kalender (30) > default Available.
 * Dihitung batch (konstan jumlah query terhadap banyaknya ruangan) agar daftar hasil pencarian tidak N+1.
 */
export interface DerivedStatus {
  status: RoomStatus;
  /** null = default (tidak ada sumber aktif) */
  source: StatusSource | null;
  /** sejak kapan sumber ini berlaku */
  since: Date | null;
  /** sampai kapan (null = tidak terbatas / default) */
  until: Date | null;
}

export interface BusySlot { startsAt: Date; endsAt: Date; source: 'RESERVATION' | 'CHECKIN' | 'CALENDAR' }

const DEFAULT: DerivedStatus = { status: 'AVAILABLE', source: null, since: null, until: null };
const DEFAULT_TTL_MIN = 30;

const PRIORITY: Record<StatusSource, number> = { ADMIN: 100, CHECKIN: 80, MANUAL: 60, RESERVATION: 40, CALENDAR: 30 };

export async function manualTtlMinutes(db: PrismaClient): Promise<number> {
  const s = await db.setting.findUnique({ where: { key: 'status.manual_ttl_minutes' } });
  return typeof s?.value === 'number' && s.value > 0 ? s.value : DEFAULT_TTL_MIN;
}

export async function deriveStatuses(db: PrismaClient, roomIds: string[], now = appNow()): Promise<Map<string, DerivedStatus>> {
  const out = new Map<string, DerivedStatus>(roomIds.map((id) => [id, DEFAULT]));
  if (roomIds.length === 0) return out;
  const ttlMs = (await manualTtlMinutes(db)) * 60_000;

  const [events, reservations, calendar] = await Promise.all([
    db.roomStatusEvent.findMany({
      where: {
        roomId: { in: roomIds }, startsAt: { lte: now },
        OR: [
          { expiresAt: { gt: now } },
          { expiresAt: null, source: 'ADMIN' },
          { expiresAt: null, source: 'MANUAL', startsAt: { gt: new Date(now.getTime() - ttlMs) } },
        ],
      },
      orderBy: [{ priority: 'desc' }, { startsAt: 'desc' }, { createdAt: 'desc' }],
    }),
    db.reservation.findMany({
      where: {
        roomId: { in: roomIds }, endsAt: { gt: now },
        // CHECKED_IN dihitung sejak check-in (boleh sebelum jam mulai booking); CONFIRMED sejak jam mulai
        OR: [{ status: 'CONFIRMED', startsAt: { lte: now } }, { status: 'CHECKED_IN' }],
      },
      select: { roomId: true, status: true, startsAt: true, endsAt: true, checkedInAt: true },
    }),
    db.calendarEvent.findMany({
      where: { roomId: { in: roomIds }, startsAt: { lte: now }, endsAt: { gt: now } },
      select: { roomId: true, startsAt: true, endsAt: true },
    }),
  ]);

  // kandidat per ruangan → pilih prioritas tertinggi
  const best = new Map<string, DerivedStatus & { p: number }>();
  const offer = (roomId: string, c: DerivedStatus & { p: number }) => {
    const cur = best.get(roomId);
    if (!cur || c.p > cur.p) best.set(roomId, c);
  };
  for (const e of events) {
    const until = e.expiresAt ?? (e.source === 'MANUAL' ? new Date(e.startsAt.getTime() + ttlMs) : null);
    offer(e.roomId, { status: e.status, source: e.source, since: e.startsAt, until, p: e.priority });
  }
  for (const r of reservations) {
    if (r.status === 'CHECKED_IN') offer(r.roomId, { status: 'OCCUPIED', source: 'CHECKIN', since: r.checkedInAt ?? r.startsAt, until: r.endsAt, p: PRIORITY.CHECKIN });
    else offer(r.roomId, { status: 'RESERVED', source: 'RESERVATION', since: r.startsAt, until: r.endsAt, p: PRIORITY.RESERVATION });
  }
  for (const c of calendar) offer(c.roomId, { status: 'RESERVED', source: 'CALENDAR', since: c.startsAt, until: c.endsAt, p: PRIORITY.CALENDAR });

  for (const [id, { p: _p, ...s }] of best) out.set(id, s);
  return out;
}

/** Rentang sibuk ruangan (tanpa identitas pemesan) dalam `hours` jam ke depan — untuk "rentang waktu" di detail. */
export async function busySlots(db: PrismaClient, roomId: string, now = appNow(), hours = 24): Promise<BusySlot[]> {
  const to = new Date(now.getTime() + hours * 3_600_000);
  const [res, cal] = await Promise.all([
    db.reservation.findMany({ where: { roomId, status: { in: ['CONFIRMED', 'CHECKED_IN'] }, endsAt: { gt: now }, startsAt: { lt: to } }, select: { startsAt: true, endsAt: true, status: true } }),
    db.calendarEvent.findMany({ where: { roomId, endsAt: { gt: now }, startsAt: { lt: to } }, select: { startsAt: true, endsAt: true } }),
  ]);
  const slots: BusySlot[] = [
    ...res.map((r) => ({ startsAt: r.startsAt, endsAt: r.endsAt, source: (r.status === 'CHECKED_IN' ? 'CHECKIN' : 'RESERVATION') as BusySlot['source'] })),
    ...cal.map((c) => ({ startsAt: c.startsAt, endsAt: c.endsAt, source: 'CALENDAR' as const })),
  ];
  return slots.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
