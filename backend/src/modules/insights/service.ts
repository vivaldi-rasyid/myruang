import type { Prisma, PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { AppError, notFound } from '../../lib/errors.js';
import { deriveStatuses } from '../../lib/room-status.js';
import { busySlots } from '../../lib/room-status.js';
import { buildingWhere, cardDto, roomInclude } from '../rooms/service.js';
import { wibDayStart } from '../reservations/service.js';
import type { PredictionQuery, RecoQuery } from './schema.js';
import { appNow } from '../../lib/clock.js';

const DAY = 86_400_000, HOUR = 3_600_000, WIB = 7 * HOUR;
export const WEEKS = 8;
export const FIRST_HOUR = 7, LAST_HOUR = 20; // jam operasional 07:00–21:00
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const r2 = (n: number) => Math.round(n * 100) / 100;
const level = (p: number) => (p < 0.34 ? 'LOW' : p < 0.67 ? 'MEDIUM' : 'HIGH') as 'LOW' | 'MEDIUM' | 'HIGH';
const wibDate = (d: Date) => new Date(d.getTime() + WIB).toISOString().slice(0, 10);
const dowOf = (dayStart: Date) => (Math.floor((dayStart.getTime() + WIB) / DAY) + 3) % 7; // 0=Senin

export interface Session { roomId: string; start: Date; end: Date }

/**
 * FR-X01 (AI-1): frekuensi historis. Untuk tiap jam: (hari-sama yang terisi + 0,5) ÷ (jumlah hari-sama + 1) — smoothing Laplace
 * agar sampel kecil tidak ekstrem. `dayStart` = awal hari target (WIB→UTC). Sampel = hari dengan hari-minggu sama dalam WEEKS minggu sebelum `dayStart` (< hari ini).
 */
export function hourlyProbabilities(sessions: Session[], dayStart: Date, now = appNow()) {
  const dates: Date[] = [];
  for (let w = 1; w <= WEEKS; w++) { const d = new Date(dayStart.getTime() - w * 7 * DAY); if (d.getTime() < now.getTime()) dates.push(d); }
  const out: { hour: number; occupied: number }[] = [];
  // hari sampel yang ada aktivitas sama sekali → dasar keyakinan (ruangan baru/tanpa riwayat = LOW)
  const active = dates.filter((d) => sessions.some((s) => s.start.getTime() < d.getTime() + DAY && s.end.getTime() > d.getTime())).length;
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
    let occ = 0;
    for (const d of dates) {
      const a = d.getTime() + h * HOUR, b = a + HOUR;
      if (sessions.some((s) => s.start.getTime() < b && s.end.getTime() > a)) occ++;
    }
    out.push({ hour: h, occupied: occ });
  }
  return { weeks: dates.length, active, hours: out.map((o) => ({ hour: o.hour, p: (o.occupied + 0.5) / (dates.length + 1) })) };
}

const sessionEnd = (s: { checkedOutAt: Date | null; endsAt: Date }) => s.checkedOutAt ?? s.endsAt;

export class InsightsService {
  constructor(private readonly prisma: PrismaClient) {}

  private historic(roomIds: string[], from: Date, to: Date) {
    return this.prisma.reservation.findMany({
      where: { roomId: { in: roomIds }, checkedInAt: { not: null, gte: from, lt: to }, status: { in: ['COMPLETED', 'CHECKED_IN'] } },
      select: { roomId: true, checkedInAt: true, checkedOutAt: true, endsAt: true },
    }).then((rows) => rows.map((r): Session => ({ roomId: r.roomId, start: r.checkedInAt!, end: sessionEnd(r) })));
  }

  async prediction(roomId: string, q: z.infer<typeof PredictionQuery>, now = appNow()) {
    const room = await this.prisma.room.findFirst({ where: { id: roomId, deletedAt: null, isActive: true }, select: { id: true } });
    if (!room) throw notFound('Ruangan');
    const date = q.date ?? wibDate(now);
    const dayStart = wibDayStart(date);
    if (Number.isNaN(dayStart.getTime())) throw new AppError(400, 'VALIDATION_ERROR', 'Tanggal tidak valid.', [{ path: 'date', message: 'Tanggal tidak valid' }]);
    const dayEnd = new Date(dayStart.getTime() + DAY);
    const [hist, res, cal] = await Promise.all([
      this.historic([roomId], new Date(dayStart.getTime() - WEEKS * 7 * DAY - DAY), dayStart),
      this.prisma.reservation.findMany({ where: { roomId, status: { in: ['CONFIRMED', 'CHECKED_IN'] }, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } }, select: { startsAt: true, endsAt: true } }),
      this.prisma.calendarEvent.findMany({ where: { roomId, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } }, select: { startsAt: true, endsAt: true } }),
    ]);
    const { weeks, active, hours } = hourlyProbabilities(hist, dayStart, now);
    const booked = [...res, ...cal];
    const out = hours.map(({ hour, p }) => {
      const a = dayStart.getTime() + hour * HOUR, b = a + HOUR;
      const known = booked.some((x) => x.startsAt.getTime() < b && x.endsAt.getTime() > a);
      const prob = known ? 1 : p;
      return { hour, probability: r2(prob), level: level(prob), known };
    });
    const upcoming = out.filter((h) => dayStart.getTime() + (h.hour + 1) * HOUR > now.getTime());
    const best = [...upcoming].sort((x, y) => x.probability - y.probability || x.hour - y.hour).slice(0, 3).map((h) => h.hour).sort((a, b) => a - b);
    return { roomId, date, weekday: dowOf(dayStart), sampleWeeks: weeks, activeWeeks: active, confidence: active >= 6 ? 'HIGH' as const : active >= 3 ? 'MEDIUM' as const : 'LOW' as const, hours: out, bestHours: best };
  }

  /** FR-X03 (AI-3): skor heuristik (status, riwayat, gedung favorit, tersimpan, kecocokan kapasitas, prediksi 2 jam, kelonggaran). */
  async recommendations(userId: string, q: z.infer<typeof RecoQuery>, now = appNow()) {
    if (q.facilities.some((f) => !UUID.test(f))) return { data: [], basis: { personalized: false, historySessions: 0 } };
    const where: Prisma.RoomWhereInput = {
      deletedAt: null, isActive: true,
      ...(q.building && buildingWhere(q.building)), ...(q.minCapacity !== undefined && { capacity: { gte: q.minCapacity } }),
      AND: q.facilities.map((id) => ({ facilities: { some: { facilityId: id } } })),
    };
    const rooms = await this.prisma.room.findMany({ where, include: roomInclude });
    if (rooms.length === 0) return { data: [], basis: { personalized: false, historySessions: 0 } };
    const ids = rooms.map((r) => r.id);
    const dayStart = wibDayStart(wibDate(now));
    const since90 = new Date(now.getTime() - 90 * DAY);
    const [statuses, mine, saved, hist] = await Promise.all([
      deriveStatuses(this.prisma, ids, now),
      this.prisma.reservation.findMany({ where: { userId, status: { in: ['COMPLETED', 'CHECKED_IN'] }, checkedInAt: { gte: since90 } }, select: { roomId: true, room: { select: { buildingId: true, capacity: true } } } }),
      this.prisma.savedRoom.findMany({ where: { userId, roomId: { in: ids } }, select: { roomId: true } }),
      this.historic(ids, new Date(dayStart.getTime() - WEEKS * 7 * DAY - DAY), dayStart),
    ]);
    const savedSet = new Set(saved.map((s) => s.roomId));
    const perRoom = new Map<string, number>(), perBuilding = new Map<string, number>();
    for (const m of mine) { perRoom.set(m.roomId, (perRoom.get(m.roomId) ?? 0) + 1); perBuilding.set(m.room.buildingId, (perBuilding.get(m.room.buildingId) ?? 0) + 1); }
    const favBuilding = [...perBuilding.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const avgCap = mine.length ? mine.reduce((s, m) => s + m.room.capacity, 0) / mine.length : null;
    const byRoom = new Map<string, Session[]>();
    for (const s of hist) byRoom.set(s.roomId, [...(byRoom.get(s.roomId) ?? []), s]);
    const hourNow = Math.floor(((now.getTime() - dayStart.getTime()) / HOUR));

    const scored = await Promise.all(rooms.map(async (r) => {
      const st = statuses.get(r.id)!;
      const reasons: string[] = [];
      let score = st.status === 'AVAILABLE' ? 50 : st.status === 'RESERVED' ? 10 : 0;
      if (st.status === 'AVAILABLE') reasons.push('Tersedia sekarang');
      const used = perRoom.get(r.id) ?? 0;
      if (used) { score += Math.min(20, used * 5); reasons.push(`Pernah Anda pakai ${used}×`); }
      if (favBuilding && r.buildingId === favBuilding) { score += 8; reasons.push(`Di gedung yang sering Anda pakai (${r.building.code})`); }
      if (savedSet.has(r.id)) { score += 10; reasons.push('Ada di daftar tersimpan Anda'); }
      const target = avgCap ?? q.minCapacity ?? null;
      if (target) {
        const fit = avgCap ? Math.max(0, 1 - Math.abs(r.capacity - target) / target) : Math.min(1, target / r.capacity);
        score += Math.round(10 * fit);
        if (fit >= 0.7) reasons.push(avgCap ? 'Kapasitas sesuai kebiasaan Anda' : 'Kapasitas pas dengan kebutuhan');
      }
      const probs = hourlyProbabilities(byRoom.get(r.id) ?? [], dayStart, now).hours;
      const next = probs.filter((h) => h.hour >= hourNow && h.hour < hourNow + 2);
      if (next.length) {
        const p = next.reduce((s, h) => Math.max(s, h.p), 0);
        score += Math.round(15 * (1 - p));
        if (p < 0.4) reasons.push('Biasanya lengang 2 jam ke depan');
      }
      if (st.status === 'AVAILABLE') {
        const slots = await busySlots(this.prisma, r.id, now, 1);
        if (slots.length === 0) { score += 5; reasons.push('Bebas minimal 1 jam ke depan'); }
      }
      return { ...cardDto(r, st, savedSet.has(r.id)), score: Math.round(score), reasons };
    }));
    scored.sort((a, b) => b.score - a.score || a.building.code.localeCompare(b.building.code) || a.number.localeCompare(b.number));
    return { data: scored.slice(0, q.limit), basis: { personalized: mine.length > 0, historySessions: mine.length } };
  }
}
