import { generateKeyPairSync } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { fcmProvider, logProvider, pushState, type PushMessage } from '../../src/lib/push.js';
import { sendReminders } from '../../src/lib/reminders.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let b: Building;
let n = 0, u = 0;
const MIN = 60_000;
const at = (m: number) => new Date(Date.now() + m * MIN);
const call = (m: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, h: Record<string, string> | undefined, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
const newRoom = () => makeRoom(app.prisma, b.id, { number: `D${++n}` });
const newUser = async () => { const tag = `pr${++u}`; const user = await makeUser(app.prisma, tag); return { user, h: (await login(app, emailOf(tag))).auth }; };
const sent: { token: string; msg: PushMessage }[] = [];
const invalid = new Set<string>();
const settle = () => new Promise((r) => setTimeout(r, 60)); // push berjalan async (fire-and-forget)
const notes = async (userId: string, type?: string) => app.prisma.notification.findMany({ where: { userId, ...(type && { type: type as 'SYSTEM' }) }, orderBy: { createdAt: 'desc' } });
const TOKEN = (s: string) => `${s}-${TAG}-`.padEnd(30, 'x');

beforeAll(async () => { app = await buildTestApp(); b = await makeBuilding(app.prisma, 'pr'); });
beforeEach(() => { sent.length = 0; invalid.clear(); pushState.provider = { async send(token, msg) { sent.push({ token, msg }); return invalid.has(token) ? 'invalid' : 'ok'; } }; });
afterEach(() => { vi.unstubAllGlobals(); });
afterAll(async () => { pushState.provider = logProvider; await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('perangkat & push (HW-2)', () => {
  it('daftar token (idempoten, pindah akun), cabut; tanpa login 401; validasi', async () => {
    const a = await newUser(); const o = await newUser();
    const token = TOKEN('dev1');
    expect((await call('PUT', '/me/devices', a.h, { token, platform: 'ANDROID' })).json()).toEqual({ registered: true });
    expect((await call('PUT', '/me/devices', a.h, { token, platform: 'ANDROID' })).statusCode).toBe(200);
    expect(await app.prisma.deviceToken.count({ where: { token } })).toBe(1);
    await call('PUT', '/me/devices', o.h, { token, platform: 'IOS' }); // perangkat ganti akun
    expect((await app.prisma.deviceToken.findUniqueOrThrow({ where: { token } })).userId).toBe(o.user.id);
    expect((await call('DELETE', `/me/devices/${encodeURIComponent(token)}`, a.h)).statusCode).toBe(200); // bukan miliknya → tidak terhapus
    expect(await app.prisma.deviceToken.count({ where: { token } })).toBe(1);
    await call('DELETE', `/me/devices/${encodeURIComponent(token)}`, o.h);
    expect(await app.prisma.deviceToken.count({ where: { token } })).toBe(0);
    expect((await call('PUT', '/me/devices', undefined, { token, platform: 'ANDROID' })).statusCode).toBe(401);
    expect((await call('PUT', '/me/devices', a.h, { token: 'pendek', platform: 'ANDROID' })).statusCode).toBe(400);
    expect((await call('PUT', '/me/devices', a.h, { token, platform: 'SYMBIAN' })).statusCode).toBe(400);
  });
  it('notifikasi memicu push ke semua perangkat pengguna; token tidak berlaku dihapus', async () => {
    const a = await newUser(); const r = await newRoom();
    const t1 = TOKEN('p1'), t2 = TOKEN('p2');
    await call('PUT', '/me/devices', a.h, { token: t1, platform: 'ANDROID' }); await call('PUT', '/me/devices', a.h, { token: t2, platform: 'ANDROID' });
    invalid.add(t2);
    const rep = await app.inject({ method: 'POST', url: `/api/v1/admin/reservations/${(await call('POST', '/reservations', a.h, { roomId: r.id, startsAt: at(300).toISOString(), durationMinutes: 30 })).json().id}/cancel`, headers: (await login(app, emailOf('pr1'))).auth, payload: {} });
    expect(rep.statusCode).toBe(403); // mahasiswa bukan admin
    const admin = await makeUser(app.prisma, 'pra', { role: 'ADMIN' });
    const ah = (await login(app, emailOf('pra', 'ADMIN'))).auth;
    const id = (await call('GET', '/reservations/mine', a.h)).json().data[0].id;
    await call('POST', `/admin/reservations/${id}/cancel`, ah, { reason: 'uji' });
    await settle();
    expect(sent.map((s) => s.token).sort()).toEqual([t1, t2].sort());
    expect(sent[0].msg).toMatchObject({ title: 'Pemesanan dibatalkan admin' });
    expect(Object.values(sent[0].msg.data ?? {}).every((v) => typeof v === 'string')).toBe(true);
    expect(await app.prisma.deviceToken.count({ where: { token: t2 } })).toBe(0); // dihapus
    expect(await app.prisma.deviceToken.count({ where: { token: t1 } })).toBe(1);
    void admin;
  });
  it('FCM v1: JWT service account → token → send; 404/UNREGISTERED → invalid; error lain → melempar', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    config.FCM_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'proj-x', client_email: 'sa@proj-x.iam.gserviceaccount.com', private_key: privateKey });
    const calls: { url: string; body: string }[] = [];
    let mode: 'ok' | 'gone' | 'err' = 'ok';
    vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
      calls.push({ url: String(u), body: String(init?.body) });
      if (String(u).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'ya29.x', expires_in: 3600 }));
      if (mode === 'gone') return new Response('{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}', { status: 404 });
      if (mode === 'err') return new Response('boom', { status: 500 });
      expect((init?.headers as Record<string, string>).authorization).toBe('Bearer ya29.x');
      return new Response('{}');
    }));
    expect(await fcmProvider.send('tok-1', { title: 'Judul', body: 'Isi', data: { a: '1' } })).toBe('ok');
    const send = calls.find((c) => c.url.includes('/v1/projects/proj-x/messages:send'))!;
    expect(JSON.parse(send.body)).toMatchObject({ message: { token: 'tok-1', notification: { title: 'Judul', body: 'Isi' }, data: { a: '1' } } });
    const jwt = new URLSearchParams(calls[0].body).get('assertion')!;
    expect(jwt.split('.')).toHaveLength(3);
    expect(JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())).toMatchObject({ iss: 'sa@proj-x.iam.gserviceaccount.com', scope: expect.stringContaining('firebase.messaging') });
    mode = 'gone'; expect(await fcmProvider.send('tok-2', { title: 'x', body: 'y' })).toBe('invalid');
    mode = 'err'; await expect(fcmProvider.send('tok-3', { title: 'x', body: 'y' })).rejects.toThrow(/FCM 500/);
    config.FCM_SERVICE_ACCOUNT = undefined;
  });
});

describe('pengingat (FR-U04)', () => {
  it('BOOKING_REMINDER: dalam jendela 15 mnt, sekali saja (dedupe), tidak untuk booking yang dibuat setelah jendela terbuka', async () => {
    const a = await newUser(); const r1 = await newRoom(); const r2 = await newRoom();
    const early = await app.prisma.reservation.create({ data: { code: `T5-${TAG}-r1`, roomId: r1.id, userId: a.user.id, startsAt: at(10), endsAt: at(70), createdAt: at(-120) } });
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-r2`, roomId: r2.id, userId: a.user.id, startsAt: at(12), endsAt: at(72), createdAt: at(-1) } });
    const out = await sendReminders(app.prisma, app.realtime);
    expect(out.booking).toBeGreaterThanOrEqual(1);
    let list = await notes(a.user.id, 'BOOKING_REMINDER');
    expect(list).toHaveLength(1);
    expect(list[0].data).toMatchObject({ reservationId: early.id });
    await sendReminders(app.prisma, app.realtime);
    list = await notes(a.user.id, 'BOOKING_REMINDER');
    expect(list).toHaveLength(1);
  });
  it('booking di luar jendela (>15 mnt lagi) belum diingatkan', async () => {
    const a = await newUser(); const r = await newRoom();
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-r3`, roomId: r.id, userId: a.user.id, startsAt: at(120), endsAt: at(180), createdAt: at(-300) } });
    await sendReminders(app.prisma, app.realtime);
    expect(await notes(a.user.id, 'BOOKING_REMINDER')).toHaveLength(0);
  });
  it('CHECKOUT_REMINDER: sisa ≤10 mnt, sekali; check-out lebih awal membatalkan pengingat', async () => {
    const a = await newUser(); const o = await newUser(); const r1 = await newRoom(); const r2 = await newRoom(); const r3 = await newRoom();
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-c1`, roomId: r1.id, userId: a.user.id, startsAt: at(-50), endsAt: at(8), status: 'CHECKED_IN', checkedInAt: at(-49) } });
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-c2`, roomId: r2.id, userId: o.user.id, startsAt: at(-50), endsAt: at(8), status: 'CHECKED_IN', checkedInAt: at(-49) } });
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-c3`, roomId: r3.id, userId: o.user.id, startsAt: at(-80), endsAt: at(40), status: 'CHECKED_IN', checkedInAt: at(-79) } }); // masih lama
    // o check-out sebelum job berjalan
    await app.prisma.reservation.update({ where: { code: `T5-${TAG}-c2` }, data: { status: 'COMPLETED', checkedOutAt: new Date() } });
    await sendReminders(app.prisma, app.realtime); await sendReminders(app.prisma, app.realtime);
    const mine = await notes(a.user.id, 'CHECKOUT_REMINDER');
    expect(mine).toHaveLength(1);
    expect(mine[0].body).toMatch(/±\d+ menit/);
    expect(await notes(o.user.id, 'CHECKOUT_REMINDER')).toHaveLength(0);
  });
  it('pengingat ikut mengirim push ke perangkat terdaftar', async () => {
    const a = await newUser(); const r = await newRoom();
    const t = TOKEN('rem');
    await call('PUT', '/me/devices', a.h, { token: t, platform: 'ANDROID' });
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-c4`, roomId: r.id, userId: a.user.id, startsAt: at(-50), endsAt: at(5), status: 'CHECKED_IN', checkedInAt: at(-49) } });
    await sendReminders(app.prisma, app.realtime); await settle();
    expect(sent.some((s) => s.token === t && s.msg.title === 'Waktu hampir habis')).toBe(true);
  });
});

describe('ruangan tersimpan tersedia (SAVED_ROOM_AVAILABLE)', () => {
  it('transisi Occupied → Available memberi tahu penyimpan, sekali dalam 30 mnt; bukan transisi pertama', async () => {
    const a = await newUser(); const o = await newUser(); const r = await newRoom();
    await call('PUT', `/me/saved-rooms/${r.id}`, a.h);
    const ci = await call('POST', '/checkins', o.h, { roomId: r.id, durationMinutes: 30 }); // → OCCUPIED (observasi pertama, tanpa notifikasi)
    expect(ci.statusCode).toBe(201);
    await settle();
    expect(await notes(a.user.id, 'SAVED_ROOM_AVAILABLE')).toHaveLength(0);
    await call('POST', `/checkins/${ci.json().reservation.id}/checkout`, o.h);
    await settle(); await settle();
    const got = await notes(a.user.id, 'SAVED_ROOM_AVAILABLE');
    expect(got).toHaveLength(1);
    expect(got[0].data).toMatchObject({ roomId: r.id });
    // siklus kedua dalam 30 mnt → tidak dobel
    const ci2 = await call('POST', '/checkins', o.h, { roomId: r.id, durationMinutes: 30 });
    await settle();
    await call('POST', `/checkins/${ci2.json().reservation.id}/checkout`, o.h);
    await settle(); await settle();
    expect(await notes(a.user.id, 'SAVED_ROOM_AVAILABLE')).toHaveLength(1);
    expect(await notes(o.user.id, 'SAVED_ROOM_AVAILABLE')).toHaveLength(0); // tidak menyimpan
  });
});
