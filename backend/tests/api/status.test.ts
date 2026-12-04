import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let s1: User, adm: User;
let a1: Record<string, string>, a2: Record<string, string>, aa: Record<string, string>;
let b: Building;
let n = 0;
const MIN = 60_000;
const call = (m: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, h: Record<string, string> | undefined, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
const newRoom = () => makeRoom(app.prisma, b.id, { number: `S${++n}` });
const act = (h: Record<string, string>, id: string, action: string) => call('POST', `/rooms/${id}/status`, h, { action });

beforeAll(async () => {
  app = await buildTestApp();
  s1 = await makeUser(app.prisma, 'st1'); await makeUser(app.prisma, 'st2'); adm = await makeUser(app.prisma, 'sta', { role: 'ADMIN' });
  a1 = (await login(app, emailOf('st1'))).auth; a2 = (await login(app, emailOf('st2'))).auth; aa = (await login(app, emailOf('sta', 'ADMIN'))).auth;
  b = await makeBuilding(app.prisma, 'st');
});
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('crowdsourcing (FR-U03)', () => {
  it('Saya Masuk → Occupied (manual, TTL 30 mnt); Confirm memperpanjang; Saya Keluar → Available', async () => {
    const r = await newRoom();
    expect((await call('GET', `/rooms/${r.id}/status`, a1)).json().status).toMatchObject({ status: 'AVAILABLE', source: null });
    const e = (await act(a1, r.id, 'enter')).json();
    expect(e).toMatchObject({ effective: true, status: { status: 'OCCUPIED', source: 'MANUAL' } });
    const ttl = (new Date(e.status.until).getTime() - Date.now()) / MIN;
    expect(ttl).toBeGreaterThan(29); expect(ttl).toBeLessThanOrEqual(30);
    // konfirmasi oleh pengguna lain memperpanjang masa berlaku (event baru, timestamp server)
    await app.prisma.roomStatusEvent.updateMany({ where: { roomId: r.id }, data: { startsAt: new Date(Date.now() - 20 * MIN), expiresAt: new Date(Date.now() + 10 * MIN) } });
    const c = (await act(a2, r.id, 'confirm')).json();
    expect((new Date(c.status.until).getTime() - Date.now()) / MIN).toBeGreaterThan(29);
    const l = (await act(a1, r.id, 'leave')).json();
    expect(l.status).toMatchObject({ status: 'AVAILABLE', source: 'MANUAL' });
    expect(await app.prisma.roomStatusEvent.count({ where: { roomId: r.id } })).toBe(3); // semua event tercatat (A-14)
  });
  it('Confirm saat tidak terisi → 409; aksi tak dikenal 400; ruangan tak ada 404; tanpa login 401', async () => {
    const r = await newRoom();
    expect((await act(a1, r.id, 'confirm')).json().error.code).toBe('NOT_OCCUPIED');
    expect((await act(a1, r.id, 'terbang')).statusCode).toBe(400);
    expect((await act(a1, '00000000-0000-4000-8000-000000000000', 'enter')).statusCode).toBe(404);
    expect((await call('POST', `/rooms/${r.id}/status`, undefined, { action: 'enter' })).statusCode).toBe(401);
  });
  it('status manual kedaluwarsa setelah TTL → kembali ke turunan (Available)', async () => {
    const r = await newRoom();
    await act(a1, r.id, 'enter');
    await app.prisma.roomStatusEvent.updateMany({ where: { roomId: r.id }, data: { startsAt: new Date(Date.now() - 40 * MIN), expiresAt: new Date(Date.now() - 10 * MIN) } });
    expect((await call('GET', `/rooms/${r.id}/status`, a1)).json().status).toMatchObject({ status: 'AVAILABLE', source: null });
  });
  it('konflik: update terbaru menang pada prioritas sama; check-in aktif & admin mengalahkan crowdsourcing (effective=false)', async () => {
    const r = await newRoom();
    await act(a1, r.id, 'enter');
    await new Promise((x) => setTimeout(x, 5));
    expect((await act(a2, r.id, 'leave')).json().status.status).toBe('AVAILABLE'); // terbaru menang
    // check-in aktif orang lain (prioritas 80)
    await app.prisma.reservation.create({ data: { code: `T5-st-${Date.now()}`, roomId: r.id, userId: s1.id, startsAt: new Date(Date.now() - MIN), endsAt: new Date(Date.now() + 30 * MIN), status: 'CHECKED_IN', checkedInAt: new Date(Date.now() - MIN) } });
    const x = (await act(a2, r.id, 'leave')).json();
    expect(x).toMatchObject({ effective: false, status: { status: 'OCCUPIED', source: 'CHECKIN' } });
    // admin (100) di atas semuanya
    await call('PUT', `/admin/rooms/${r.id}/status`, aa, { status: 'AVAILABLE', note: 'Cek rutin' });
    const y = (await act(a2, r.id, 'enter')).json();
    expect(y).toMatchObject({ effective: false, status: { status: 'AVAILABLE', source: 'ADMIN' } });
  });
  it('"Saya Keluar" oleh pemilik check-in aktif → arahkan ke Check Out', async () => {
    const r = await newRoom();
    await makeUser(app.prisma, 'st3');
    const a3 = (await login(app, emailOf('st3'))).auth;
    expect((await call('POST', '/checkins', a3, { roomId: r.id })).statusCode).toBe(201);
    expect((await act(a3, r.id, 'leave')).json().error.code).toBe('USE_CHECKOUT');
  });
});

describe('override admin', () => {
  it('RBAC; set berbatas waktu; clear; audit', async () => {
    const r = await newRoom();
    expect((await call('PUT', `/admin/rooms/${r.id}/status`, a1, { status: 'OCCUPIED' })).statusCode).toBe(403);
    expect((await call('DELETE', `/admin/rooms/${r.id}/status`, a1)).statusCode).toBe(403);
    expect((await call('PUT', `/admin/rooms/${r.id}/status`, undefined, { status: 'OCCUPIED' })).statusCode).toBe(401);
    const exp = new Date(Date.now() + 60 * MIN).toISOString();
    const s = (await call('PUT', `/admin/rooms/${r.id}/status`, aa, { status: 'OCCUPIED', expiresAt: exp, note: 'Perawatan AC' })).json();
    expect(s.status).toMatchObject({ status: 'OCCUPIED', source: 'ADMIN', until: exp });
    expect((await call('PUT', `/admin/rooms/${r.id}/status`, aa, { status: 'OCCUPIED', expiresAt: new Date(Date.now() - MIN).toISOString() })).json().error.code).toBe('VALIDATION_ERROR');
    expect((await call('PUT', `/admin/rooms/${r.id}/status`, aa, { status: 'TERBANG' })).statusCode).toBe(400);
    const cleared = (await call('DELETE', `/admin/rooms/${r.id}/status`, aa)).json();
    expect(cleared.status).toMatchObject({ status: 'AVAILABLE', source: null });
    for (const action of ['room.status_override', 'room.status_clear']) {
      const row = await app.prisma.auditLog.findFirst({ where: { action, entityId: r.id } });
      expect(row?.actorId).toBe(adm.id);
    }
  });
});
