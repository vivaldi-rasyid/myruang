import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, Facility, Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { detectAnomalies } from '../../src/lib/anomaly.js';
import { hourlyProbabilities } from '../../src/modules/insights/service.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeFacility, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let b: Building;
let fac: Facility;
let started = new Date();
let n = 0, u = 0;
const MIN = 60_000, DAY = 86_400_000, WIB = 7 * 3_600_000;
const at = (m: number) => new Date(Date.now() + m * MIN);
const call = (m: 'GET' | 'POST', url: string, h?: Record<string, string>, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
const newUser = async () => { const tag = `in${++u}`; const user = await makeUser(app.prisma, tag); return { user, h: (await login(app, emailOf(tag))).auth }; };
const todayWib = () => new Date(Date.now() + WIB).toISOString().slice(0, 10);
const dayStart = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - WIB);
const done = (room: Room, user: User, start: Date, end: Date, o: { auto?: boolean } = {}) =>
  app.prisma.reservation.create({ data: { code: `T5-${TAG}-i${++n}`, roomId: room.id, userId: user.id, startsAt: start, endsAt: new Date(Math.min(end.getTime(), start.getTime() + 4 * 3_600_000)), status: 'COMPLETED', checkedInAt: start, checkedOutAt: end, autoCheckedOut: o.auto ?? false } });

beforeAll(async () => { app = await buildTestApp(); b = await makeBuilding(app.prisma, 'in'); fac = await makeFacility(app.prisma, 'in'); started = new Date(); });
afterAll(async () => {
  await app.prisma.notification.deleteMany({ where: { title: 'Anomali baru terdeteksi', createdAt: { gte: started } } }); // dikirim ke semua admin (termasuk seed)
  await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close();
});

describe('prediksi (FR-X01)', () => {
  it('hourlyProbabilities: smoothing Laplace & hanya hari-minggu sama', () => {
    const target = dayStart('2026-12-07'); // Senin
    const mk = (d: string) => ({ roomId: 'r', start: new Date(dayStart(d).getTime() + 9 * 3_600_000), end: new Date(dayStart(d).getTime() + 11 * 3_600_000) });
    const sessions = ['2026-11-30', '2026-11-23', '2026-11-16'].map(mk).concat([mk('2026-12-01')]); // 3 Senin + 1 Selasa (diabaikan)
    const r = hourlyProbabilities(sessions, target, new Date('2026-12-07T01:00:00Z'));
    expect(r.weeks).toBe(8);
    expect(r.active).toBe(3);
    const p = (h: number) => r.hours.find((x) => x.hour === h)!.p;
    expect(p(9)).toBeCloseTo((3 + 0.5) / 9, 5);
    expect(p(10)).toBeCloseTo((3 + 0.5) / 9, 5);
    expect(p(12)).toBeCloseTo(0.5 / 9, 5);
  });
  it('prediksi per jam: tinggi pada jam yang biasa terisi, rendah lainnya, jadwal pasti = 1, confidence dari riwayat', async () => {
    const { h, user } = await newUser();
    const room = await makeRoom(app.prisma, b.id, { number: 'PR1' }); const empty = await makeRoom(app.prisma, b.id, { number: 'PR2' });
    const today = todayWib();
    for (let w = 1; w <= 8; w++) { const d = new Date(dayStart(today).getTime() - w * 7 * DAY); await done(room, user, new Date(d.getTime() + 9 * 3_600_000), new Date(d.getTime() + 11 * 3_600_000)); }
    const startAfternoon = new Date(dayStart(today).getTime() + 15 * 3_600_000);
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-pk`, roomId: room.id, userId: user.id, startsAt: startAfternoon, endsAt: new Date(startAfternoon.getTime() + 3_600_000) } });
    const r = (await call('GET', `/rooms/${room.id}/prediction`, h)).json();
    expect(r).toMatchObject({ roomId: room.id, date: today, sampleWeeks: 8, activeWeeks: 8, confidence: 'HIGH' });
    expect(r.hours).toHaveLength(14);
    const at9 = r.hours.find((x: { hour: number }) => x.hour === 9);
    expect(at9).toMatchObject({ level: 'HIGH', known: false }); expect(at9.probability).toBeGreaterThan(0.9);
    expect(r.hours.find((x: { hour: number }) => x.hour === 13)).toMatchObject({ level: 'LOW', known: false });
    expect(r.hours.find((x: { hour: number }) => x.hour === 15)).toMatchObject({ probability: 1, known: true, level: 'HIGH' });
    expect(r.bestHours.length).toBeLessThanOrEqual(3);
    expect(r.bestHours.every((x: number) => ![9, 10, 15].includes(x))).toBe(true);
    const e = (await call('GET', `/rooms/${empty.id}/prediction`, h)).json();
    expect(e).toMatchObject({ confidence: 'LOW', activeWeeks: 0 });
    expect(e.hours.every((x: { level: string }) => x.level === 'LOW')).toBe(true);
    const fut = (await call('GET', `/rooms/${empty.id}/prediction?date=${new Date(Date.now() + 3 * DAY + WIB).toISOString().slice(0, 10)}`, h)).json();
    expect(fut.bestHours).toEqual([7, 8, 9]);
  });
  it('validasi: tanggal salah 400, ruangan tak ada 404, wajib login', async () => {
    const { h } = await newUser(); const room = await makeRoom(app.prisma, b.id, { number: 'PR3' });
    expect((await call('GET', `/rooms/${room.id}/prediction?date=besok`, h)).statusCode).toBe(400);
    expect((await call('GET', `/rooms/${room.id}/prediction?date=2026-13-40`, h)).statusCode).toBe(400);
    expect((await call('GET', '/rooms/00000000-0000-4000-8000-000000000000/prediction', h)).statusCode).toBe(404);
    expect((await call('GET', `/rooms/${room.id}/prediction`)).statusCode).toBe(401);
  });
});

describe('rekomendasi (FR-X03)', () => {
  it('skor: riwayat memengaruhi urutan + alasan; status terisi paling bawah; pengguna baru tidak personal', async () => {
    const a = await newUser(); const fresh = await newUser();
    const r1 = await makeRoom(app.prisma, b.id, { number: 'RC1', capacity: 30 });
    const r2 = await makeRoom(app.prisma, b.id, { number: 'RC2', capacity: 30 });
    const r3 = await makeRoom(app.prisma, b.id, { number: 'RC3', capacity: 30 });
    for (let i = 1; i <= 3; i++) await done(r1, a.user, at(-i * 1440 - 120), at(-i * 1440 - 60));
    await app.prisma.roomStatusEvent.create({ data: { roomId: r3.id, status: 'OCCUPIED', source: 'ADMIN', priority: 100, startsAt: at(-1) } });
    const res = (await call('GET', `/rooms/recommendations?building=${b.id}&limit=10`, a.h)).json();
    const order = res.data.map((x: { number: string }) => x.number).filter((x: string) => x.startsWith('RC'));
    expect(order[0]).toBe('RC1');
    expect(order[order.length - 1]).toBe('RC3');
    const top = res.data[0];
    expect(top.reasons).toEqual(expect.arrayContaining(['Tersedia sekarang', 'Pernah Anda pakai 3×']));
    expect(top.score).toBeGreaterThan(res.data.find((x: { number: string }) => x.number === 'RC3').score);
    expect(res.basis).toEqual({ personalized: true, historySessions: 3 });
    const f = (await call('GET', `/rooms/recommendations?building=${b.id}`, fresh.h)).json();
    expect(f.basis).toEqual({ personalized: false, historySessions: 0 });
    expect(f.data[0].reasons.join()).not.toContain('Pernah Anda pakai');
  });
  it('filter: kapasitas minimum, fasilitas (AND), limit; id fasilitas tak valid → kosong; wajib login', async () => {
    const a = await newUser();
    const big = await makeRoom(app.prisma, b.id, { number: 'RF1', capacity: 120, facilityIds: [fac.id] });
    await makeRoom(app.prisma, b.id, { number: 'RF2', capacity: 10 });
    const q = async (qs: string) => (await call('GET', `/rooms/recommendations?building=${b.id}&${qs}`, a.h)).json().data.map((x: { id: string }) => x.id);
    expect(await q('minCapacity=100')).toEqual([big.id]);
    expect(await q(`facilities=${fac.id}`)).toEqual([big.id]);
    expect((await q('limit=2')).length).toBe(2);
    expect(await q("facilities=x'%20OR%201=1--")).toEqual([]);
    expect((await call('GET', '/rooms/recommendations?limit=0', a.h)).statusCode).toBe(400);
    expect((await call('GET', '/rooms/recommendations')).statusCode).toBe(401);
  });
});

describe('deteksi anomali (FR-X02)', () => {
  it('menandai durasi terlalu pendek / melebihi batas / > rata-rata+3σ; idempoten; sesi otomatis & normal tidak ditandai; muncul di antrean admin', async () => {
    const a = await newUser(); const adm = await makeUser(app.prisma, 'ina', { role: 'ADMIN' }); const ah = (await login(app, emailOf('ina', 'ADMIN'))).auth;
    const room = await makeRoom(app.prisma, b.id, { number: 'AN1' });
    const now = new Date();
    const out = at(-20);
    const short = await done(room, a.user, new Date(out.getTime() - 1 * MIN), out);
    const auto = await done(room, a.user, new Date(out.getTime() - 1 * MIN), out, { auto: true });
    const normal = await done(room, a.user, new Date(out.getTime() - 60 * MIN), out);
    const huge = await done(room, a.user, new Date(out.getTime() - 1000 * MIN), out); // 1000 mnt ≫ batas 240 & ≫ rata-rata+3σ
    const r1 = await detectAnomalies(app.prisma, app.realtime, now, 1);
    expect(r1.stats.samples).toBeGreaterThanOrEqual(30); // seed menyediakan statistik
    const flags = await app.prisma.anomalyFlag.findMany({ where: { roomId: room.id } });
    const of = (id: string) => flags.filter((f) => f.reservationId === id).map((f) => f.type).sort();
    expect(of(short.id)).toEqual(['SHORT_DURATION']);
    expect(of(huge.id)).toEqual(['LONG_DURATION', 'OVER_LIMIT']);
    expect(of(auto.id)).toEqual([]);
    expect(of(normal.id)).toEqual([]);
    const r2 = await detectAnomalies(app.prisma, app.realtime, now, 1);
    expect(r2.created).toBe(0);
    expect(await app.prisma.anomalyFlag.count({ where: { roomId: room.id } })).toBe(3);
    const list = (await call('GET', '/admin/anomalies?status=open&pageSize=100', ah)).json();
    expect(list.data.filter((x: { room: { id: string } }) => x.room.id === room.id)).toHaveLength(3);
    const alert = await app.prisma.notification.findFirst({ where: { userId: adm.id, title: 'Anomali baru terdeteksi' } });
    expect(alert?.type).toBe('ADMIN_ALERT');
  });
  it('status berkedip: ≥ 6 pembaruan manual dalam 15 menit → STATUS_FLAPPING sekali', async () => {
    const a = await newUser(); const room = await makeRoom(app.prisma, b.id, { number: 'AN2' });
    for (let i = 0; i < 6; i++) await app.prisma.roomStatusEvent.create({ data: { roomId: room.id, status: i % 2 ? 'AVAILABLE' : 'OCCUPIED', source: 'MANUAL', priority: 60, userId: a.user.id, expiresAt: at(30) } });
    const r = await detectAnomalies(app.prisma, app.realtime, new Date(), 1);
    expect(r.byType.STATUS_FLAPPING).toBeGreaterThanOrEqual(1);
    expect(await app.prisma.anomalyFlag.count({ where: { roomId: room.id, type: 'STATUS_FLAPPING' } })).toBe(1);
    await detectAnomalies(app.prisma, app.realtime, new Date(), 1);
    expect(await app.prisma.anomalyFlag.count({ where: { roomId: room.id, type: 'STATUS_FLAPPING' } })).toBe(1);
  });
});
