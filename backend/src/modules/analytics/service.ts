import { Prisma, type PrismaClient } from '@prisma/client';
import ExcelJS from 'exceljs';
import type { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { deriveStatuses } from '../../lib/room-status.js';
import { pageMeta, skipTake } from '../../lib/schemas.js';
import { wibDayStart } from '../reservations/service.js';
import type { RangeQuery, UtilizationQuery } from './schema.js';
import { appNow } from '../../lib/clock.js';

const DAY = 86_400_000;
const WIB = 7 * 3_600_000;
export const OPEN_HOURS_PER_DAY = 14; // 07:00–21:00
const MAX_DAYS = 366;
const EXPORT_MAX_ROWS = 50_000;
const wibDate = (d: Date) => new Date(d.getTime() + WIB).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;
const WIB_TS = (col: Prisma.Sql) => Prisma.sql`((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta')`;

export interface Range { from: string; to: string; days: number; start: Date; end: Date; buildingId?: string; roomId?: string }

export function resolveRange(q: z.infer<typeof RangeQuery>, now = appNow()): Range {
  const to = q.to ?? wibDate(now);
  const toStart = wibDayStart(to);
  if (Number.isNaN(toStart.getTime()) || wibDate(toStart) !== to) throw new AppError(400, 'VALIDATION_ERROR', 'Tanggal akhir tidak valid.', [{ path: 'to', message: 'Tanggal tidak valid' }]);
  const from = q.from ?? wibDate(new Date(toStart.getTime() - 29 * DAY));
  const start = wibDayStart(from);
  if (Number.isNaN(start.getTime()) || wibDate(start) !== from) throw new AppError(400, 'VALIDATION_ERROR', 'Tanggal awal tidak valid.', [{ path: 'from', message: 'Tanggal tidak valid' }]);
  const end = new Date(toStart.getTime() + DAY);
  const days = Math.round((end.getTime() - start.getTime()) / DAY);
  if (days < 1) throw new AppError(400, 'INVALID_RANGE', 'Tanggal awal harus sebelum atau sama dengan tanggal akhir.', [{ path: 'from', message: 'Rentang terbalik' }]);
  if (days > MAX_DAYS) throw new AppError(400, 'INVALID_RANGE', `Rentang maksimal ${MAX_DAYS} hari.`, [{ path: 'from', message: 'Rentang terlalu panjang' }]);
  return { from, to, days, start, end, buildingId: q.buildingId, roomId: q.roomId };
}

/** Fragmen WHERE sesi terpakai (r = reservations, rm = rooms). Hanya sesi yang benar-benar check-in dan tidak dibatalkan. */
const usedWhere = (g: Range) => Prisma.sql`r.checked_in_at IS NOT NULL AND r.status IN ('COMPLETED'::"ReservationStatus", 'CHECKED_IN'::"ReservationStatus")
  AND r.checked_in_at >= ${g.start} AND r.checked_in_at < ${g.end}
  ${g.buildingId ? Prisma.sql`AND rm.building_id = ${g.buildingId}::uuid` : Prisma.empty}
  ${g.roomId ? Prisma.sql`AND r.room_id = ${g.roomId}::uuid` : Prisma.empty}`;
const DURATION = Prisma.sql`EXTRACT(EPOCH FROM (COALESCE(r.checked_out_at, LEAST(r.ends_at, now() AT TIME ZONE 'UTC')) - r.checked_in_at))`;

export class AnalyticsService {
  constructor(private readonly prisma: PrismaClient) {}

  private async scopeRooms(g: Range) {
    return this.prisma.room.count({ where: { deletedAt: null, isActive: true, ...(g.buildingId && { buildingId: g.buildingId }), ...(g.roomId && { id: g.roomId }) } });
  }

  private async rows(g: Range, limit: number, offset = 0) {
    return this.prisma.$queryRaw<{ checked_in_at: Date; room: string; purpose: string | null; user_name: string; dur: number }[]>`
      SELECT r.checked_in_at, (b.code || ' ' || rm.number) AS room, r.purpose, u.name AS user_name, (${DURATION} / 60.0)::float8 AS dur
      FROM reservations r JOIN rooms rm ON rm.id = r.room_id JOIN buildings b ON b.id = rm.building_id JOIN users u ON u.id = r.user_id
      WHERE ${usedWhere(g)} ORDER BY r.checked_in_at DESC, r.id LIMIT ${limit} OFFSET ${offset}`;
  }

  async utilization(q: z.infer<typeof UtilizationQuery>) {
    const g = resolveRange(q);
    const [kpiRow, roomRows, dayRows, heat, total, rooms, tbl] = await Promise.all([
      this.prisma.$queryRaw<{ sessions: number; hours: number | null; avg_min: number | null; users: number }[]>`
        SELECT count(*)::int AS sessions, (sum(${DURATION}) / 3600.0)::float8 AS hours, (avg(${DURATION}) / 60.0)::float8 AS avg_min, count(DISTINCT r.user_id)::int AS users
        FROM reservations r JOIN rooms rm ON rm.id = r.room_id WHERE ${usedWhere(g)}`,
      this.prisma.$queryRaw<{ room_id: string; label: string; sessions: number; hours: number }[]>`
        SELECT r.room_id::text, (b.code || ' ' || rm.number) AS label, count(*)::int AS sessions, (sum(${DURATION}) / 3600.0)::float8 AS hours
        FROM reservations r JOIN rooms rm ON rm.id = r.room_id JOIN buildings b ON b.id = rm.building_id WHERE ${usedWhere(g)}
        GROUP BY r.room_id, b.code, rm.number ORDER BY hours DESC, label LIMIT 50`,
      this.prisma.$queryRaw<{ day: string; sessions: number; hours: number }[]>`
        SELECT to_char(${WIB_TS(Prisma.sql`r.checked_in_at`)}, 'YYYY-MM-DD') AS day, count(*)::int AS sessions, (sum(${DURATION}) / 3600.0)::float8 AS hours
        FROM reservations r JOIN rooms rm ON rm.id = r.room_id WHERE ${usedWhere(g)} GROUP BY 1`,
      this.prisma.$queryRaw<{ dow: number; hour: number; sessions: number }[]>`
        SELECT (EXTRACT(ISODOW FROM ${WIB_TS(Prisma.sql`r.checked_in_at`)})::int - 1) AS dow, EXTRACT(HOUR FROM ${WIB_TS(Prisma.sql`r.checked_in_at`)})::int AS hour, count(*)::int AS sessions
        FROM reservations r JOIN rooms rm ON rm.id = r.room_id WHERE ${usedWhere(g)} GROUP BY 1, 2 ORDER BY 1, 2`,
      this.prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM reservations r JOIN rooms rm ON rm.id = r.room_id WHERE ${usedWhere(g)}`,
      this.scopeRooms(g),
      this.rows(g, q.pageSize, skipTake(q).skip),
    ]);
    const k = kpiRow[0];
    const hours = k?.hours ?? 0;
    const byDayMap = new Map(dayRows.map((d) => [d.day, d]));
    const byDay = Array.from({ length: g.days }, (_, i) => { const d = wibDate(new Date(g.start.getTime() + i * DAY)); const x = byDayMap.get(d); return { date: d, sessions: x?.sessions ?? 0, hoursUsed: r2(x?.hours ?? 0) }; });
    const capacity = rooms * g.days * OPEN_HOURS_PER_DAY;
    return {
      range: { from: g.from, to: g.to, days: g.days },
      kpi: { sessions: k?.sessions ?? 0, hoursUsed: r2(hours), avgDurationMin: r2(k?.avg_min ?? 0), uniqueUsers: k?.users ?? 0, rooms, utilizationRate: capacity > 0 ? Math.min(1, r2(hours / capacity)) : 0 },
      byRoom: roomRows.map((x) => ({ roomId: x.room_id, label: x.label, sessions: x.sessions, hoursUsed: r2(x.hours) })),
      byDay,
      heatmap: heat,
      table: { data: tbl.map((x) => ({ date: wibDate(x.checked_in_at), checkedInAt: x.checked_in_at.toISOString(), room: x.room, purpose: x.purpose, user: x.user_name, durationMin: r2(x.dur) })), meta: pageMeta(q, total[0]?.n ?? 0) },
    };
  }

  /** Ekspor laporan pemanfaatan (FR-A04): xlsx 4 lembar atau csv penggunaan. */
  async export(q: z.infer<typeof RangeQuery> & { format: 'xlsx' | 'csv' }) {
    const g = resolveRange(q);
    const u = await this.utilization({ ...q, page: 1, pageSize: 1 });
    const all = await this.rows(g, EXPORT_MAX_ROWS);
    const rowsOut = all.map((x) => ({ date: wibDate(x.checked_in_at), room: x.room, purpose: x.purpose ?? '', user: x.user_name, duration: r2(x.dur) }));
    const name = `utilisasi-${g.from}_${g.to}`;
    if (q.format === 'csv') {
      const esc = (v: string | number) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; // cegah formula injection
      const lines = [['Tanggal', 'Ruangan', 'Digunakan untuk', 'Pengguna', 'Durasi (menit)'].join(','), ...rowsOut.map((r) => [r.date, r.room, r.purpose, r.user, r.duration].map(esc).join(','))];
      return { filename: `${name}.csv`, contentType: 'text/csv; charset=utf-8', body: Buffer.from(`﻿${lines.join('\r\n')}\r\n`, 'utf8'), rows: rowsOut.length };
    }
    const wb = new ExcelJS.Workbook();
    wb.creator = 'MyRuang'; wb.created = appNow();
    const head = (ws: ExcelJS.Worksheet) => { ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }]; };
    const s1 = wb.addWorksheet('Ringkasan');
    s1.columns = [{ header: 'Metrik', key: 'k', width: 34 }, { header: 'Nilai', key: 'v', width: 22 }];
    s1.addRows([
      { k: 'Periode (WIB)', v: `${g.from} s.d. ${g.to}` }, { k: 'Jumlah sesi', v: u.kpi.sessions }, { k: 'Total jam terpakai', v: u.kpi.hoursUsed },
      { k: 'Rata-rata durasi (menit)', v: u.kpi.avgDurationMin }, { k: 'Pengguna unik', v: u.kpi.uniqueUsers }, { k: 'Jumlah ruangan', v: u.kpi.rooms },
      { k: 'Tingkat utilisasi', v: u.kpi.utilizationRate }, { k: 'Asumsi jam operasional/hari', v: `${OPEN_HOURS_PER_DAY} jam (07:00–21:00)` },
    ]);
    head(s1);
    const s2 = wb.addWorksheet('Per Ruangan');
    s2.columns = [{ header: 'Ruangan', key: 'label', width: 24 }, { header: 'Sesi', key: 'sessions', width: 10 }, { header: 'Jam terpakai', key: 'hoursUsed', width: 14 }];
    s2.addRows(u.byRoom); head(s2);
    const s3 = wb.addWorksheet('Per Hari');
    s3.columns = [{ header: 'Tanggal', key: 'date', width: 14 }, { header: 'Sesi', key: 'sessions', width: 10 }, { header: 'Jam terpakai', key: 'hoursUsed', width: 14 }];
    s3.addRows(u.byDay); head(s3);
    const s4 = wb.addWorksheet('Penggunaan');
    s4.columns = [{ header: 'Tanggal', key: 'date', width: 14 }, { header: 'Ruangan', key: 'room', width: 22 }, { header: 'Digunakan untuk', key: 'purpose', width: 32 }, { header: 'Pengguna', key: 'user', width: 28 }, { header: 'Durasi (menit)', key: 'duration', width: 16 }];
    s4.addRows(rowsOut); head(s4);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return { filename: `${name}.xlsx`, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: buf, rows: rowsOut.length };
  }

  async crowdsourcing(q: z.infer<typeof RangeQuery>) {
    const g = resolveRange(q);
    const where: Prisma.ReportWhereInput = { createdAt: { gte: g.start, lt: g.end }, ...((g.roomId || g.buildingId) && { room: { ...(g.roomId && { id: g.roomId }), ...(g.buildingId && { buildingId: g.buildingId }) } }) };
    const [st, cat, rooms, days] = await Promise.all([
      this.prisma.report.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.report.groupBy({ by: ['category'], where, _count: { _all: true } }),
      this.prisma.report.groupBy({ by: ['roomId'], where, _count: { _all: true }, orderBy: { _count: { roomId: 'desc' } }, take: 10 }),
      this.prisma.report.findMany({ where, select: { createdAt: true } }),
    ]);
    const n = (s: string) => st.find((x) => x.status === s)?._count._all ?? 0;
    const labels = await this.prisma.room.findMany({ where: { id: { in: rooms.map((r) => r.roomId) } }, select: { id: true, number: true, building: { select: { code: true } } } });
    const lm = new Map(labels.map((r) => [r.id, `${r.building.code} ${r.number}`]));
    const perDay = new Map<string, number>();
    for (const d of days) perDay.set(wibDate(d.createdAt), (perDay.get(wibDate(d.createdAt)) ?? 0) + 1);
    const reviewed = n('VALID') + n('INVALID');
    return {
      range: { from: g.from, to: g.to, days: g.days },
      kpi: { total: n('PENDING') + reviewed, pending: n('PENDING'), valid: n('VALID'), invalid: n('INVALID'), validRate: reviewed ? r2(n('VALID') / reviewed) : 0 },
      byCategory: cat.map((c) => ({ category: c.category, count: c._count._all })),
      byDay: Array.from({ length: g.days }, (_, i) => { const d = wibDate(new Date(g.start.getTime() + i * DAY)); return { date: d, count: perDay.get(d) ?? 0 }; }),
      topRooms: rooms.map((r) => ({ roomId: r.roomId, label: lm.get(r.roomId) ?? r.roomId, count: r._count._all })),
    };
  }

  /** Kartu dashboard admin: status ruangan saat ini (turunan), sesi hari ini/aktif, antrean, 7 hari terakhir. */
  async dashboard() {
    const now = appNow();
    const todayStart = wibDayStart(wibDate(now));
    const rooms = await this.prisma.room.findMany({ where: { deletedAt: null, isActive: true }, select: { id: true } });
    const st = await deriveStatuses(this.prisma, rooms.map((r) => r.id), now);
    const count = (s: string) => [...st.values()].filter((x) => x.status === s).length;
    const g = resolveRange({ from: wibDate(new Date(todayStart.getTime() - 6 * DAY)), to: wibDate(now) }, now);
    const [today, active, pending, anomalies, recent, week] = await Promise.all([
      this.prisma.reservation.count({ where: { checkedInAt: { gte: todayStart }, status: { in: ['COMPLETED', 'CHECKED_IN'] } } }),
      this.prisma.reservation.count({ where: { status: 'CHECKED_IN', endsAt: { gt: now } } }),
      this.prisma.report.count({ where: { status: 'PENDING' } }), this.prisma.anomalyFlag.count({ where: { resolvedAt: null } }),
      this.prisma.report.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, code: true, category: true, status: true, createdAt: true, room: { select: { number: true, building: { select: { code: true } } } } } }),
      this.utilization({ from: g.from, to: g.to, page: 1, pageSize: 1 }),
    ]);
    return {
      rooms: { total: rooms.length, available: count('AVAILABLE'), occupied: count('OCCUPIED'), reserved: count('RESERVED') },
      sessionsToday: today, activeSessions: active, pendingReports: pending, openAnomalies: anomalies,
      last7Days: week.byDay,
      recentReports: recent.map((r) => ({ id: r.id, code: r.code, category: r.category, status: r.status, room: `${r.room.building.code} ${r.room.number}`, createdAt: r.createdAt.toISOString() })),
    };
  }
}
