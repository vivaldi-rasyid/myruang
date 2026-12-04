import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import type { Building } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let url: string;
let token: string;
let h: Record<string, string>;
let b: Building;
const sockets: Socket[] = [];
const sock = (auth?: object) => { const s = connect(url, { auth, transports: ['websocket'], reconnection: false, forceNew: true }); sockets.push(s); return s; };
const once = <T>(s: Socket, ev: string, ms = 3000) => new Promise<T>((res, rej) => { const t = setTimeout(() => rej(new Error(`timeout ${ev}`)), ms); s.once(ev, (v: T) => { clearTimeout(t); res(v); }); });
const noEvent = (s: Socket, ev: string, ms = 400) => new Promise<boolean>((res) => { const f = () => res(false); s.once(ev, f); setTimeout(() => { s.off(ev, f); res(true); }, ms); });
const emitAck = (s: Socket, ev: string, ...args: unknown[]) => new Promise<{ ok: boolean }>((res) => s.emit(ev, ...args, res));

beforeAll(async () => {
  app = await buildTestApp();
  await app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  await makeUser(app.prisma, 'rt1');
  const l = await login(app, emailOf('rt1'));
  token = l.body.accessToken; h = l.auth;
  b = await makeBuilding(app.prisma, 'rt');
});
afterAll(async () => { sockets.forEach((s) => s.close()); await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('Socket.IO room:status (COM-1)', () => {
  it('tanpa/ dengan token salah ditolak', async () => {
    for (const auth of [undefined, { token: 'abc' }]) {
      const s = sock(auth);
      expect((await once<Error>(s, 'connect_error')).message).toBe('UNAUTHORIZED');
    }
  });
  it('subscribe ruangan → menerima update ≤ 1 dtk setelah Saya Masuk; ruangan lain tidak; watch-all menerima semua', async () => {
    const r1 = await makeRoom(app.prisma, b.id, { number: 'W1' });
    const r2 = await makeRoom(app.prisma, b.id, { number: 'W2' });
    const sub = sock({ token }); await once(sub, 'connect');
    expect((await emitAck(sub, 'rooms:subscribe', [r1.id])).ok).toBe(true);
    expect((await emitAck(sub, 'rooms:subscribe', ['bukan-uuid'])).ok).toBe(false);
    const all = sock({ token }); await once(all, 'connect');
    await emitAck(all, 'rooms:watch-all');

    const t0 = Date.now();
    const p = once<{ roomId: string; status: { status: string; source: string } }>(sub, 'room:status');
    const pAll = once<{ roomId: string }>(all, 'room:status');
    const res = await app.inject({ method: 'POST', url: `/api/v1/rooms/${r1.id}/status`, headers: h, payload: { action: 'enter' } });
    expect(res.statusCode).toBe(200);
    const ev = await p;
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(ev).toMatchObject({ roomId: r1.id, status: { status: 'OCCUPIED', source: 'MANUAL' } });
    expect((await pAll).roomId).toBe(r1.id);

    // r2 berubah: sub (hanya r1) tidak menerima, all menerima
    const quiet = noEvent(sub, 'room:status');
    const pAll2 = once<{ roomId: string }>(all, 'room:status');
    await app.inject({ method: 'POST', url: `/api/v1/rooms/${r2.id}/status`, headers: h, payload: { action: 'enter' } });
    expect((await pAll2).roomId).toBe(r2.id);
    expect(await quiet).toBe(true);

    // unsubscribe
    await emitAck(sub, 'rooms:unsubscribe', [r1.id]);
    const quiet2 = noEvent(sub, 'room:status');
    await app.inject({ method: 'POST', url: `/api/v1/rooms/${r1.id}/status`, headers: h, payload: { action: 'leave' } });
    expect(await quiet2).toBe(true);
  });
  it('booking berjalan & check-out menyiarkan perubahan', async () => {
    const r = await makeRoom(app.prisma, b.id, { number: 'W3' });
    const s = sock({ token }); await once(s, 'connect'); await emitAck(s, 'rooms:subscribe', [r.id]);
    const p1 = once<{ status: { status: string; source: string } }>(s, 'room:status');
    const ci = await app.inject({ method: 'POST', url: '/api/v1/checkins', headers: h, payload: { qrCode: r.qrCode, durationMinutes: 30 } });
    expect((await p1).status).toMatchObject({ status: 'OCCUPIED', source: 'CHECKIN' });
    const p2 = once<{ status: { status: string } }>(s, 'room:status');
    await app.inject({ method: 'POST', url: `/api/v1/checkins/${ci.json().reservation.id}/checkout`, headers: h });
    expect((await p2).status.status).toBe('AVAILABLE');
  });
});
