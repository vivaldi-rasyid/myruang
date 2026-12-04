import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import type { Building, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { sweep } from '../../src/lib/sweeper.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let url: string;
let s1: User, s2: User;
let a1: Record<string, string>, a2: Record<string, string>, aa: Record<string, string>;
let t1: string, ta: string;
let b: Building;
const sockets: Socket[] = [];
const call = (m: 'GET' | 'POST', url: string, h: Record<string, string> | undefined, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
const sock = (token: string) => { const s = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true }); sockets.push(s); return s; };
const once = <T>(s: Socket, ev: string, ms = 3000) => new Promise<T>((res, rej) => { const t = setTimeout(() => rej(new Error(`timeout ${ev}`)), ms); s.once(ev, (v: T) => { clearTimeout(t); res(v); }); });
const silent = (s: Socket, ev: string, ms = 400) => new Promise<boolean>((res) => { const f = () => res(false); s.once(ev, f); setTimeout(() => { s.off(ev, f); res(true); }, ms); });

beforeAll(async () => {
  app = await buildTestApp();
  await app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  s1 = await makeUser(app.prisma, 'nt1'); s2 = await makeUser(app.prisma, 'nt2'); await makeUser(app.prisma, 'nta', { role: 'ADMIN' });
  const l1 = await login(app, emailOf('nt1')); a1 = l1.auth; t1 = l1.body.accessToken;
  a2 = (await login(app, emailOf('nt2'))).auth;
  const la = await login(app, emailOf('nta', 'ADMIN')); aa = la.auth; ta = la.body.accessToken;
  b = await makeBuilding(app.prisma, 'nt');
});
afterAll(async () => { sockets.forEach((s) => s.close()); await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

const seed = (userId: string, title: string, readAt: Date | null = null) => app.prisma.notification.create({ data: { userId, type: 'SYSTEM', title, body: `isi ${title}`, readAt } });

describe('notifikasi in-app', () => {
  it('daftar milik sendiri, urut terbaru, unreadOnly, badge, tandai dibaca (idempoten), baca semua', async () => {
    const n1 = await seed(s1.id, 'satu'); await new Promise((r) => setTimeout(r, 5));
    const n2 = await seed(s1.id, 'dua'); await seed(s1.id, 'tiga', new Date()); await seed(s2.id, 'orang lain');
    const list = (await call('GET', '/notifications', a1)).json();
    expect(list.data.map((x: { title: string }) => x.title)).toContain('dua');
    expect(list.data.some((x: { title: string }) => x.title === 'orang lain')).toBe(false);
    expect(list.data.findIndex((x: { id: string }) => x.id === n2.id)).toBeLessThan(list.data.findIndex((x: { id: string }) => x.id === n1.id));
    expect(list.unreadCount).toBe(2);
    expect((await call('GET', '/notifications?unreadOnly=true', a1)).json().data).toHaveLength(2);
    expect((await call('GET', '/notifications/unread-count', a1)).json()).toEqual({ unreadCount: 2 });

    expect((await call('POST', `/notifications/${n1.id}/read`, a2)).statusCode).toBe(404); // bukan miliknya
    const r1 = (await call('POST', `/notifications/${n1.id}/read`, a1)).json();
    expect(r1.readAt).toBeTruthy();
    expect((await call('POST', `/notifications/${n1.id}/read`, a1)).json().readAt).toBe(r1.readAt); // idempoten
    expect((await call('GET', '/notifications/unread-count', a1)).json().unreadCount).toBe(1);
    expect((await call('POST', '/notifications/read-all', a1)).json()).toEqual({ updated: 1, unreadCount: 0 });
    expect((await call('GET', '/notifications/unread-count', a2)).json().unreadCount).toBe(1); // s2 tidak terpengaruh
  });
  it('wajib login', async () => {
    for (const u of ['/notifications', '/notifications/unread-count']) expect((await call('GET', u, undefined)).statusCode).toBe(401);
  });
  it('admin membatalkan pemesanan → pemilik dapat notifikasi + dorongan realtime hanya ke pemilik', async () => {
    const r = await makeRoom(app.prisma, b.id, { number: 'N1' });
    const bk = (await call('POST', '/reservations', a1, { roomId: r.id, startsAt: new Date(Date.now() + 3_600_000).toISOString(), durationMinutes: 60 })).json();
    const owner = sock(t1); await once(owner, 'connect');
    const other = sock(ta); await once(other, 'connect'); // admin: bukan pemilik
    const pushed = once<{ type: string; title: string }>(owner, 'notification:new');
    const quiet = silent(other, 'notification:new');
    await call('POST', `/admin/reservations/${bk.id}/cancel`, aa, { reason: 'Perawatan' });
    const ev = await pushed;
    expect(ev).toMatchObject({ type: 'SYSTEM', title: 'Pemesanan dibatalkan admin' });
    expect(await quiet).toBe(true);
    const mine = (await call('GET', '/notifications', a1)).json().data.find((x: { title: string }) => x.title === 'Pemesanan dibatalkan admin');
    expect(mine.body).toContain('Perawatan');
  });
  it('laporan baru → admin yang online menerima dorongan realtime (badge dashboard, A-18)', async () => {
    const r = await makeRoom(app.prisma, b.id, { number: 'N2' });
    const admin = sock(ta); await once(admin, 'connect');
    const pushed = once<{ type: string; title: string }>(admin, 'notification:new');
    const bd = '----nt';
    const payload = Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="roomId"\r\n\r\n${r.id}\r\n--${bd}\r\nContent-Disposition: form-data; name="category"\r\n\r\nCLEANLINESS\r\n--${bd}--\r\n`);
    const res = await app.inject({ method: 'POST', url: '/api/v1/reports', headers: { ...a2, 'content-type': `multipart/form-data; boundary=${bd}` }, payload });
    expect(res.statusCode).toBe(201);
    expect(await pushed).toMatchObject({ type: 'ADMIN_ALERT', title: 'Laporan baru' });
    // bersihkan notifikasi yang masuk ke SELURUH admin (termasuk admin seed)
    await app.prisma.notification.deleteMany({ where: { type: 'ADMIN_ALERT', data: { path: ['reportId'], equals: res.json().id } } });
  });
  it('auto check-out oleh sweeper → notifikasi AUTO_CHECKOUT', async () => {
    const r = await makeRoom(app.prisma, b.id, { number: 'N3' });
    const t = (m: number) => new Date(Date.now() + m * 60_000);
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-n3`, roomId: r.id, userId: s2.id, startsAt: t(-90), endsAt: t(-30), status: 'CHECKED_IN', checkedInAt: t(-89) } });
    await sweep(app.prisma, app.realtime);
    const nt = (await call('GET', '/notifications', a2)).json().data.find((x: { type: string }) => x.type === 'AUTO_CHECKOUT');
    expect(nt).toBeTruthy();
  });
});
