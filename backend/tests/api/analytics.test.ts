import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import type { FastifyInstance } from 'fastify';
import type { Building, Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let u1: User, u2: User, adm: User;
let sh: Record<string, string>, ah: Record<string, string>;
let b: Building, rA: Room, rB: Room;
const call = (url: string, h?: Record<string, string>) => app.inject({ method: 'GET', url: `/api/v1${url}`, headers: h });
const wib = (d: string, hhmm: string) => new Date(Date.parse(`${d}T${hhmm}:00Z`) - 7 * 3_600_000); // jam dinding WIB → UTC
let n = 0;
const sess = (room: Room, user: User, day: string, from: string, to: string, o: { purpose?: string | null; status?: 'COMPLETED' | 'CANCELLED' | 'CONFIRMED' } = {}) =>
  app.prisma.reservation.create({ data: { code: `T5-${TAG}-a${++n}`, roomId: room.id, userId: user.id, startsAt: wib(day, from), endsAt: wib(day, to), status: o.status ?? 'COMPLETED', checkedInAt: o.status === 'CONFIRMED' ? null : wib(day, from), checkedOutAt: (o.status ?? 'COMPLETED') === 'COMPLETED' ? wib(day, to) : null, purpose: o.purpose === undefined ? null : o.purpose } });
const base = () => `from=2026-11-01&to=2026-11-10&buildingId=${b.id}`;

beforeAll(async () => {
  app = await buildTestApp();
  u1 = await makeUser(app.prisma, 'an1'); u2 = await makeUser(app.prisma, 'an2'); adm = await makeUser(app.prisma, 'ana', { role: 'ADMIN' });
  sh = (await login(app, emailOf('an1'))).auth; ah = (await login(app, emailOf('ana', 'ADMIN'))).auth;
  b = await makeBuilding(app.prisma, 'an');
  rA = await makeRoom(app.prisma, b.id, { number: 'A1' }); rB = await makeRoom(app.prisma, b.id, { number: 'B1' });
  await sess(rA, u1, '2026-11-02', '09:00', '11:00', { purpose: 'Rapat BEM' });   // Senin, 120 mnt
  await sess(rA, u2, '2026-11-09', '09:30', '10:00');                            // Senin, 30 mnt
  await sess(rB, u1, '2026-11-03', '14:00', '15:00', { purpose: '=SUM(1+1)' });  // Selasa, 60 mnt (uji formula injection)
  await sess(rB, u2, '2026-11-04', '10:00', '11:00', { status: 'CANCELLED' });   // dibatalkan → tidak dihitung
  await sess(rB, u2, '2026-11-20', '10:00', '11:00');                            // di luar rentang
});
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('RBAC & validasi', () => {
  it('401 tanpa token, 403 mahasiswa untuk semua endpoint analytics', async () => {
    for (const u of ['/admin/dashboard', `/admin/reports/utilization?${base()}`, `/admin/reports/crowdsourcing?${base()}`, `/admin/reports/utilization/export?${base()}`]) {
      expect((await call(u)).statusCode, u).toBe(401);
      expect((await call(u, sh)).statusCode, u).toBe(403);
    }
  });
  it('rentang terbalik / >366 hari / format salah → 400', async () => {
    expect((await call('/admin/reports/utilization?from=2026-11-10&to=2026-11-01', ah)).json().error.code).toBe('INVALID_RANGE');
    expect((await call('/admin/reports/utilization?from=2024-01-01&to=2026-01-01', ah)).json().error.code).toBe('INVALID_RANGE');
    expect((await call('/admin/reports/utilization?from=kemarin', ah)).statusCode).toBe(400);
    expect((await call('/admin/reports/utilization?from=2026-13-45&to=2026-13-46', ah)).statusCode).toBe(400);
  });
});

describe('laporan pemanfaatan (FR-A04)', () => {
  it('KPI, per ruangan, per hari, heatmap WIB, hanya sesi check-in tidak dibatalkan dalam rentang', async () => {
    const r = (await call(`/admin/reports/utilization?${base()}`, ah)).json();
    expect(r.range).toEqual({ from: '2026-11-01', to: '2026-11-10', days: 10 });
    expect(r.kpi).toEqual({ sessions: 3, hoursUsed: 3.5, avgDurationMin: 70, uniqueUsers: 2, rooms: 2, utilizationRate: 0.01 });
    expect(r.byRoom).toEqual([{ roomId: rA.id, label: `${b.code} A1`, sessions: 2, hoursUsed: 2.5 }, { roomId: rB.id, label: `${b.code} B1`, sessions: 1, hoursUsed: 1 }]);
    expect(r.byDay).toHaveLength(10);
    expect(r.byDay.find((d: { date: string }) => d.date === '2026-11-02')).toEqual({ date: '2026-11-02', sessions: 1, hoursUsed: 2 });
    expect(r.byDay.find((d: { date: string }) => d.date === '2026-11-01')).toEqual({ date: '2026-11-01', sessions: 0, hoursUsed: 0 });
    expect(r.heatmap).toEqual([{ dow: 0, hour: 9, sessions: 2 }, { dow: 1, hour: 14, sessions: 1 }]); // jam WIB, Senin=0
  });
  it('tabel penggunaan: urut terbaru, paginasi, tujuan & pengguna', async () => {
    const p1 = (await call(`/admin/reports/utilization?${base()}&pageSize=2`, ah)).json().table;
    expect(p1.meta).toMatchObject({ total: 3, totalPages: 2, pageSize: 2 });
    expect(p1.data.map((x: { date: string }) => x.date)).toEqual(['2026-11-09', '2026-11-03']);
    expect(p1.data[1]).toMatchObject({ room: `${b.code} B1`, purpose: '=SUM(1+1)', user: u1.name, durationMin: 60 });
    const p2 = (await call(`/admin/reports/utilization?${base()}&pageSize=2&page=2`, ah)).json().table;
    expect(p2.data).toHaveLength(1);
    expect(p2.data[0]).toMatchObject({ date: '2026-11-02', purpose: 'Rapat BEM', durationMin: 120 });
  });
  it('filter ruangan; rentang kosong → nol (bukan error)', async () => {
    const one = (await call(`/admin/reports/utilization?${base()}&roomId=${rB.id}`, ah)).json();
    expect(one.kpi).toMatchObject({ sessions: 1, rooms: 1, hoursUsed: 1 });
    const empty = (await call(`/admin/reports/utilization?from=2026-01-01&to=2026-01-07&buildingId=${b.id}`, ah)).json();
    expect(empty.kpi).toEqual({ sessions: 0, hoursUsed: 0, avgDurationMin: 0, uniqueUsers: 0, rooms: 2, utilizationRate: 0 });
    expect(empty.byDay).toHaveLength(7); expect(empty.byRoom).toEqual([]); expect(empty.table.data).toEqual([]); expect(empty.table.meta.total).toBe(0);
  });
  it('ekspor xlsx valid: 4 lembar, isi sesuai, tercatat di audit', async () => {
    const res = await call(`/admin/reports/utilization/export?${base()}&format=xlsx`, ah);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(res.headers['content-disposition']).toContain('utilisasi-2026-11-01_2026-11-10.xlsx');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.rawPayload as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Ringkasan', 'Per Ruangan', 'Per Hari', 'Penggunaan']);
    const use = wb.getWorksheet('Penggunaan')!;
    expect(use.rowCount).toBe(4); // header + 3
    expect(wb.getWorksheet('Per Hari')!.rowCount).toBe(11);
    const sum = wb.getWorksheet('Ringkasan')!;
    expect(sum.getRow(3).getCell(2).value).toBe(3);
    expect(await app.prisma.auditLog.count({ where: { action: 'report.export', actorId: adm.id } })).toBeGreaterThanOrEqual(1);
  });
  it('ekspor csv: BOM, header, rumus di-escape (anti formula injection)', async () => {
    const res = await call(`/admin/reports/utilization/export?${base()}&format=csv`, ah);
    expect(res.headers['content-type']).toContain('text/csv');
    const txt = res.body;
    expect(txt.charCodeAt(0)).toBe(0xfeff);
    const lines = txt.slice(1).trim().split('\r\n');
    expect(lines[0]).toBe('Tanggal,Ruangan,Digunakan untuk,Pengguna,Durasi (menit)');
    expect(lines).toHaveLength(4);
    expect(txt).toContain("'=SUM(1+1)");
    expect((await call(`/admin/reports/utilization/export?${base()}&format=pdf`, ah)).statusCode).toBe(400);
  });
});

describe('crowdsourcing & dashboard', () => {
  it('KPI laporan, kategori, ruangan terbanyak', async () => {
    const mk = (room: Room, user: User, status: 'PENDING' | 'VALID' | 'INVALID', category: 'CLEANLINESS' | 'FACILITY_DAMAGE', i: number) => app.prisma.report.create({ data: { code: `RT-${TAG}-${i}`.slice(0, 20), roomId: room.id, userId: user.id, category, status, createdAt: new Date('2026-11-03T05:00:00Z'), ...(status !== 'PENDING' && { reviewedAt: new Date('2026-11-03T08:00:00Z'), reviewedById: adm.id, adminNote: 'x' }) } });
    await mk(rA, u1, 'VALID', 'CLEANLINESS', 1); await mk(rA, u2, 'VALID', 'FACILITY_DAMAGE', 2); await mk(rB, u1, 'INVALID', 'CLEANLINESS', 3); await mk(rA, u1, 'PENDING', 'CLEANLINESS', 4);
    const r = (await call(`/admin/reports/crowdsourcing?${base()}`, ah)).json();
    expect(r.kpi).toEqual({ total: 4, pending: 1, valid: 2, invalid: 1, validRate: 0.67 });
    expect(r.byCategory.sort((a: { category: string }, c: { category: string }) => a.category.localeCompare(c.category))).toEqual([{ category: 'CLEANLINESS', count: 3 }, { category: 'FACILITY_DAMAGE', count: 1 }]);
    expect(r.topRooms[0]).toEqual({ roomId: rA.id, label: `${b.code} A1`, count: 3 });
    expect(r.byDay.find((d: { date: string }) => d.date === '2026-11-03').count).toBe(4);
  });
  it('dashboard: jumlah status konsisten dan 7 hari terakhir', async () => {
    const d = (await call('/admin/dashboard', ah)).json();
    expect(d.rooms.total).toBeGreaterThanOrEqual(22);
    expect(d.rooms.available + d.rooms.occupied + d.rooms.reserved).toBe(d.rooms.total);
    expect(d.last7Days).toHaveLength(7);
    expect(d.recentReports.length).toBeLessThanOrEqual(5);
    expect(typeof d.pendingReports).toBe('number');
  });
});
