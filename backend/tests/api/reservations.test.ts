import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let s1: User, s2: User, s3: User, adm: User;
let a1: Record<string, string>, a2: Record<string, string>, a3: Record<string, string>, aa: Record<string, string>;
let b: Building;
let rooms: Room[] = [];
const MIN = 60_000, DAY = 86_400_000;
const iso = (offsetMin: number) => new Date(Date.now() + offsetMin * MIN).toISOString();
const call = (m: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, h: Record<string, string> | undefined, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
const book = (h: Record<string, string>, roomId: string, startMin: number, dur = 60, extra: object = {}) => call('POST', '/reservations', h, { roomId, startsAt: iso(startMin), durationMinutes: dur, ...extra });
let n = 0;
const newRoom = async () => { const r = await makeRoom(app.prisma, b.id, { number: `R${++n}` }); rooms.push(r); return r; };

beforeAll(async () => {
  app = await buildTestApp();
  s1 = await makeUser(app.prisma, 'rv1'); s2 = await makeUser(app.prisma, 'rv2'); s3 = await makeUser(app.prisma, 'rv3'); adm = await makeUser(app.prisma, 'rva', { role: 'ADMIN' });
  a1 = (await login(app, emailOf('rv1'))).auth; a2 = (await login(app, emailOf('rv2'))).auth; a3 = (await login(app, emailOf('rv3'))).auth; aa = (await login(app, emailOf('rva', 'ADMIN'))).auth;
  b = await makeBuilding(app.prisma, 'rv');
});
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('buat pemesanan', () => {
  it('auto-confirm: 201, kode MR-xxxxx, jendela check-in 15 mnt sebelum', async () => {
    const r = await newRoom();
    const res = await book(a1, r.id, 120, 60, { purpose: 'Belajar kelompok' });
    expect(res.statusCode).toBe(201);
    const j = res.json();
    expect(j).toMatchObject({ status: 'CONFIRMED', kind: 'BOOKING', purpose: 'Belajar kelompok', room: { id: r.id } });
    expect(j.code).toMatch(/^MR-\d{5}$/);
    expect(new Date(j.startsAt).getTime() - new Date(j.checkInOpensAt).getTime()).toBe(15 * MIN);
    expect(j.user).toBeUndefined();
  });
  it('bentrok → 409 SLOT_TAKEN; bersebelahan boleh; ruangan lain boleh', async () => {
    const r = await newRoom(); const r2 = await newRoom();
    const first = await call('POST', '/reservations', a1, { roomId: r.id, startsAt: iso(300), durationMinutes: 60 });
    expect(first.statusCode).toBe(201);
    const start = new Date(first.json().startsAt).getTime();
    expect((await call('POST', '/reservations', a2, { roomId: r.id, startsAt: new Date(start + 30 * MIN).toISOString(), durationMinutes: 60 })).json().error.code).toBe('SLOT_TAKEN');
    expect((await call('POST', '/reservations', a2, { roomId: r.id, startsAt: new Date(start + 60 * MIN).toISOString(), durationMinutes: 60 })).statusCode).toBe(201);
    expect((await call('POST', '/reservations', a2, { roomId: r2.id, startsAt: new Date(start).toISOString(), durationMinutes: 15 })).statusCode).toBe(201);
  });
  it('dua permintaan serentak ke slot sama → tepat satu berhasil', async () => {
    const r = await newRoom();
    const body = { roomId: r.id, startsAt: iso(2000), durationMinutes: 60 };
    const rs = await Promise.all([call('POST', '/reservations', a1, body), call('POST', '/reservations', a2, body)]);
    expect(rs.map((x) => x.statusCode).sort()).toEqual([201, 409]);
    expect(rs.find((x) => x.statusCode === 409)!.json().error.code).toBe('SLOT_TAKEN');
  });
  it('aturan: tumpang-tindih milik sendiri, lampau, terlalu jauh, kalender, batas jumlah', async () => {
    const r = await newRoom(); const r2 = await newRoom();
    expect((await book(a1, r.id, 3000, 60)).statusCode).toBe(201);
    expect((await book(a1, r2.id, 3030, 60)).json().error.code).toBe('USER_OVERLAP');
    expect((await book(a1, r.id, -30, 60)).json().error.code).toBe('START_IN_PAST');
    expect((await call('POST', '/reservations', a1, { roomId: r.id, startsAt: new Date(Date.now() + 40 * DAY).toISOString(), durationMinutes: 60 })).json().error.code).toBe('START_TOO_FAR');
    const cal = await app.prisma.calendarConfig.create({ data: { provider: 'MOCK', externalId: `c-${TAG}`, name: `Kal ${TAG}` } });
    await app.prisma.calendarEvent.create({ data: { calendarId: cal.id, roomId: r2.id, externalId: 'x', title: 'Kuliah', startsAt: new Date(Date.now() + 5000 * MIN), endsAt: new Date(Date.now() + 5060 * MIN) } });
    expect((await book(a2, r2.id, 5030, 30)).json().error.code).toBe('CALENDAR_CONFLICT');
    // batas 5 pemesanan mendatang (pengguna khusus s3)
    const rl = await newRoom();
    for (let i = 0; i < 5; i++) expect((await book(a3, rl.id, 10_000 + i * 120, 60)).statusCode).toBe(201);
    expect((await book(a3, rl.id, 20_000, 60)).json().error.code).toBe('BOOKING_LIMIT');
  });
  it('validasi & ruangan tidak ada/nonaktif; wajib login', async () => {
    const r = await newRoom();
    for (const bad of [{ durationMinutes: 10 }, { durationMinutes: 241 }, { durationMinutes: 30.5 }, { startsAt: 'kemarin' }, { roomId: 'x' }]) {
      expect((await call('POST', '/reservations', a1, { roomId: r.id, startsAt: iso(9000), durationMinutes: 30, ...bad })).json().error.code, JSON.stringify(bad)).toBe('VALIDATION_ERROR');
    }
    expect((await book(a1, '00000000-0000-4000-8000-000000000000', 9000)).statusCode).toBe(404);
    const off = await makeRoom(app.prisma, b.id, { number: 'OFF', isActive: false }); rooms.push(off);
    expect((await book(a1, off.id, 9000)).statusCode).toBe(404);
    expect((await call('POST', '/reservations', undefined, { roomId: r.id, startsAt: iso(9000), durationMinutes: 30 })).statusCode).toBe(401);
  });
});

describe('batal, daftar saya, detail, ketersediaan, admin', () => {
  it('pemilik membatalkan → slot bebas lagi; ulang → 409; milik orang lain → 404', async () => {
    const r = await newRoom();
    const mk = await book(a1, r.id, 4000, 60);
    const id = mk.json().id;
    expect((await call('POST', `/reservations/${id}/cancel`, a2)).statusCode).toBe(404);
    expect((await call('GET', `/reservations/${id}`, a2)).statusCode).toBe(404);
    const c = await call('POST', `/reservations/${id}/cancel`, a1);
    expect(c.json().reservation.status).toBe('CANCELLED');
    expect((await call('POST', `/reservations/${id}/cancel`, a1)).json().error.code).toBe('ALREADY_CANCELLED');
    expect((await book(a2, r.id, 4000, 60)).statusCode).toBe(201);
  });
  it('tab mine: upcoming / history; detail milik sendiri', async () => {
    const r = await newRoom();
    const id = (await book(a1, r.id, 6000, 30)).json().id;
    const up = (await call('GET', '/reservations/mine?tab=upcoming&pageSize=100', a1)).json();
    expect(up.data.some((x: { id: string }) => x.id === id)).toBe(true);
    const starts = up.data.map((x: { startsAt: string }) => x.startsAt);
    expect([...starts].sort()).toEqual(starts); // terdekat dulu
    await call('POST', `/reservations/${id}/cancel`, a1);
    expect((await call('GET', '/reservations/mine?tab=history&pageSize=100', a1)).json().data.some((x: { id: string }) => x.id === id)).toBe(true);
    expect((await call('GET', '/reservations/mine?tab=upcoming&pageSize=100', a1)).json().data.some((x: { id: string }) => x.id === id)).toBe(false);
    expect((await call('GET', '/reservations/mine?tab=active', a1)).json().data).toEqual([]);
    expect((await call('GET', `/reservations/${id}`, a1)).json().id).toBe(id);
  });
  it('availability per tanggal (WIB) memuat slot sibuk', async () => {
    const r = await newRoom();
    const start = new Date(Date.now() + 7 * DAY); start.setUTCHours(3, 0, 0, 0); // 10:00 WIB
    await call('POST', '/reservations', a1, { roomId: r.id, startsAt: start.toISOString(), durationMinutes: 60 });
    const wib = new Date(start.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    const av = (await call('GET', `/rooms/${r.id}/availability?date=${wib}`, a2)).json();
    expect(av.busy).toHaveLength(1);
    expect(av).toMatchObject({ date: wib, maxDurationMinutes: 240, checkInOpensMinutesBefore: 15 });
    expect(JSON.stringify(av)).not.toMatch(/user/i);
    const next = new Date(start.getTime() + DAY + 7 * 3_600_000).toISOString().slice(0, 10);
    expect((await call('GET', `/rooms/${r.id}/availability?date=${next}`, a2)).json().busy).toEqual([]);
    expect((await call('GET', `/rooms/${r.id}/availability?date=2026-13-45`, a2)).statusCode).toBe(400);
    expect((await call('GET', `/rooms/${r.id}/availability?date=besok`, a2)).statusCode).toBe(400);
  });
  it('admin: daftar & override-batalkan (audit); mahasiswa 403', async () => {
    const r = await newRoom();
    const id = (await book(a2, r.id, 8000, 60)).json().id;
    expect((await call('GET', '/admin/reservations', a1)).statusCode).toBe(403);
    expect((await call('POST', `/admin/reservations/${id}/cancel`, a1, {})).statusCode).toBe(403);
    const list = (await call('GET', `/admin/reservations?roomId=${r.id}`, aa)).json();
    expect(list.data[0]).toMatchObject({ id, user: { id: s2.id } });
    expect((await call('GET', `/reservations/${id}`, aa)).statusCode).toBe(200);
    const c = await call('POST', `/admin/reservations/${id}/cancel`, aa, { reason: 'Ruangan perawatan' });
    expect(c.json().reservation.status).toBe('CANCELLED');
    const a = await app.prisma.auditLog.findFirst({ where: { action: 'reservation.cancel', entityId: id } });
    expect(a?.actorId).toBe(adm.id);
    expect((a?.after as { reason: string }).reason).toBe('Ruangan perawatan');
  });
});
