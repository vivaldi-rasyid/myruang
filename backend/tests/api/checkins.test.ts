import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { sweep } from '../../src/lib/sweeper.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let users: User[] = [];
let auth: Record<string, string>[] = [];
let b: Building;
const MIN = 60_000;
const at = (m: number) => new Date(Date.now() + m * MIN);
const call = (m: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, h: Record<string, string> | undefined, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
let n = 0;
const newRoom = () => makeRoom(app.prisma, b.id, { number: `C${++n}` });
let u = 0;
/** pengguna baru per tes agar tidak saling mengganggu (batas booking/sesi aktif) */
const newUser = async () => { const tag = `ci${++u}`; users.push(await makeUser(app.prisma, tag)); auth.push((await login(app, emailOf(tag))).auth); return { user: users.at(-1)!, h: auth.at(-1)! }; };
const statusOf = async (h: Record<string, string>, roomId: string) => (await call('GET', `/rooms/${roomId}/status`, h)).json().status;
const seedRes = (room: Room, user: User, o: { s: number; e: number; status?: 'CONFIRMED' | 'CHECKED_IN'; code?: string }) =>
  app.prisma.reservation.create({ data: { code: `T5-${TAG}-${++n}`, roomId: room.id, userId: user.id, startsAt: at(o.s), endsAt: at(o.e), status: o.status ?? 'CONFIRMED', ...(o.status === 'CHECKED_IN' && { checkedInAt: at(o.s) }) } });

beforeAll(async () => { app = await buildTestApp(); b = await makeBuilding(app.prisma, 'ci'); });
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('walk-in + check-out', () => {
  it('QR valid → check-in terverifikasi, ruangan jadi Occupied (sumber CHECKIN), check-out → Available lagi', async () => {
    const { h } = await newUser(); const r = await newRoom();
    const res = await call('POST', '/checkins', h, { qrCode: r.qrCode, durationMinutes: 45, purpose: 'Rapat' });
    expect(res.statusCode).toBe(201);
    const j = res.json();
    expect(j.reservation).toMatchObject({ kind: 'WALK_IN', status: 'CHECKED_IN', checkInVerified: true, purpose: 'Rapat' });
    expect(j.remainingSeconds).toBeGreaterThan(44 * 60);
    expect(await statusOf(h, r.id)).toMatchObject({ status: 'OCCUPIED', source: 'CHECKIN' });
    const act = (await call('GET', '/checkins/active', h)).json();
    expect(act.active.reservation.id).toBe(j.reservation.id);
    expect((await call('GET', '/reservations/mine?tab=active', h)).json().data).toHaveLength(1);
    const out = await call('POST', `/checkins/${j.reservation.id}/checkout`, h);
    expect(out.statusCode).toBe(200);
    expect(out.json().reservation).toMatchObject({ status: 'COMPLETED', autoCheckedOut: false });
    expect(out.json().earlyBySeconds).toBeGreaterThan(40 * 60);
    expect(out.json().reservation.checkedOutAt).toBeTruthy();
    expect(await statusOf(h, r.id)).toMatchObject({ status: 'AVAILABLE', source: null });
    expect((await call('GET', '/checkins/active', h)).json()).toEqual({ active: null });
    expect((await call('POST', `/checkins/${j.reservation.id}/checkout`, h)).json().error.code).toBe('NOT_CHECKED_IN');
  });
  it('default durasi 60 mnt; manual (roomId) → verified=false; sudah check-in → 409', async () => {
    const { h } = await newUser(); const r = await newRoom(); const r2 = await newRoom();
    const res = (await call('POST', '/checkins', h, { roomId: r.id })).json();
    expect(res.reservation.checkInVerified).toBe(false);
    const mins = (new Date(res.reservation.endsAt).getTime() - new Date(res.reservation.startsAt).getTime()) / MIN;
    expect(mins).toBe(60);
    expect((await call('POST', '/checkins', h, { qrCode: r2.qrCode })).json().error.code).toBe('ALREADY_CHECKED_IN');
  });
  it('QR tak dikenal 404, QR≠ruangan 400, tanpa qr/roomId 400, durasi >240 400, tanpa login 401', async () => {
    const { h } = await newUser(); const r = await newRoom(); const r2 = await newRoom();
    expect((await call('POST', '/checkins', h, { qrCode: 'MRQ-palsu' })).json().error.code).toBe('QR_INVALID');
    expect((await call('POST', '/checkins', h, { qrCode: r.qrCode, roomId: r2.id })).json().error.code).toBe('QR_MISMATCH');
    expect((await call('POST', '/checkins', h, {})).statusCode).toBe(400);
    expect((await call('POST', '/checkins', h, { roomId: r.id, durationMinutes: 241 })).statusCode).toBe(400);
    expect((await call('POST', '/checkins', undefined, { roomId: r.id })).statusCode).toBe(401);
  });
  it('check-out milik orang lain → 404', async () => {
    const a = await newUser(); const o = await newUser(); const r = await newRoom();
    const id = (await call('POST', '/checkins', a.h, { roomId: r.id })).json().reservation.id;
    expect((await call('POST', `/checkins/${id}/checkout`, o.h)).statusCode).toBe(404);
  });
  it('walk-in bentrok: dipakai orang lain → SLOT_TAKEN; booking mulai sebentar lagi → DURATION_TOO_LONG; durasi pas → OK; admin menutup → ROOM_BLOCKED', async () => {
    const a = await newUser(); const o = await newUser();
    const r = await newRoom();
    expect((await call('POST', '/checkins', o.h, { roomId: r.id, durationMinutes: 30 })).statusCode).toBe(201);
    expect((await call('POST', '/checkins', a.h, { roomId: r.id, durationMinutes: 15 })).json().error.code).toBe('SLOT_TAKEN');

    const r2 = await newRoom();
    await seedRes(r2, o.user, { s: 30, e: 90 });
    const tooLong = (await call('POST', '/checkins', a.h, { roomId: r2.id, durationMinutes: 60 })).json().error;
    expect(tooLong.code).toBe('DURATION_TOO_LONG');
    expect(tooLong.message).toMatch(/maks 2[89] menit|maks 30 menit/);
    expect((await call('POST', '/checkins', a.h, { roomId: r2.id, durationMinutes: 15 })).statusCode).toBe(201);

    const r3 = await newRoom();
    await app.prisma.roomStatusEvent.create({ data: { roomId: r3.id, status: 'OCCUPIED', source: 'ADMIN', priority: 100, startsAt: at(-1) } });
    const b2 = await newUser();
    expect((await call('POST', '/checkins', b2.h, { roomId: r3.id })).json().error.code).toBe('ROOM_BLOCKED');
  });
});

describe('check-in ke pemesanan', () => {
  it('terlalu awal (>15 mnt) → 409 CHECKIN_TOO_EARLY; dalam jendela → CHECKED_IN tanpa membuat reservasi baru', async () => {
    const { h, user } = await newUser(); const r = await newRoom();
    const far = await seedRes(r, user, { s: 60, e: 120 });
    const early = await call('POST', '/checkins', h, { qrCode: r.qrCode, reservationId: far.id });
    expect(early.json().error.code).toBe('CHECKIN_TOO_EARLY');
    const r2 = await newRoom();
    const near = await seedRes(r2, user, { s: 10, e: 70 });
    const ok = await call('POST', '/checkins', h, { qrCode: r2.qrCode });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().reservation).toMatchObject({ id: near.id, status: 'CHECKED_IN', kind: 'BOOKING', checkInVerified: true });
    expect(await app.prisma.reservation.count({ where: { userId: user.id } })).toBe(2);
    expect(await statusOf(h, r2.id)).toMatchObject({ status: 'OCCUPIED', source: 'CHECKIN' });
  });
  it('reservationId milik orang lain/ruangan beda → 404; dibatalkan → 409', async () => {
    const a = await newUser(); const o = await newUser(); const r = await newRoom(); const r2 = await newRoom();
    const mine = await seedRes(r, a.user, { s: 5, e: 65 });
    expect((await call('POST', '/checkins', o.h, { roomId: r.id, reservationId: mine.id })).statusCode).toBe(404);
    expect((await call('POST', '/checkins', a.h, { roomId: r2.id, reservationId: mine.id })).statusCode).toBe(404);
    await call('POST', `/reservations/${mine.id}/cancel`, a.h);
    expect((await call('POST', '/checkins', a.h, { roomId: r.id, reservationId: mine.id })).json().error.code).toBe('NOT_CHECKIN_ELIGIBLE');
  });
  it('pemesanan yang sudah check-in tidak bisa dibatalkan pemilik', async () => {
    const { h, user } = await newUser(); const r = await newRoom();
    const bk = await seedRes(r, user, { s: -5, e: 55 });
    await call('POST', '/checkins', h, { roomId: r.id });
    expect((await call('POST', `/reservations/${bk.id}/cancel`, h)).json().error.code).toBe('ALREADY_CHECKED_IN');
  });
});

describe('sweeper (auto check-out / no-show)', () => {
  it('check-in lewat waktu → COMPLETED otomatis; booking lewat tanpa check-in → NO_SHOW; yang masih berlaku tetap', async () => {
    const { user } = await newUser();
    const r1 = await newRoom(); const r2 = await newRoom(); const r3 = await newRoom();
    const stale = await app.prisma.reservation.create({ data: { code: `T5-${TAG}-s1`, roomId: r1.id, userId: user.id, startsAt: at(-90), endsAt: at(-30), status: 'CHECKED_IN', checkedInAt: at(-89) } });
    const ghost = await app.prisma.reservation.create({ data: { code: `T5-${TAG}-s2`, roomId: r2.id, userId: user.id, startsAt: at(-90), endsAt: at(-30) } });
    const live = await app.prisma.reservation.create({ data: { code: `T5-${TAG}-s3`, roomId: r3.id, userId: user.id, startsAt: at(-10), endsAt: at(50), status: 'CHECKED_IN', checkedInAt: at(-9) } });
    const out = await sweep(app.prisma, app.realtime);
    expect(out.autoCheckedOut).toBeGreaterThanOrEqual(1);
    const get = (id: string) => app.prisma.reservation.findUniqueOrThrow({ where: { id } });
    expect(await get(stale.id)).toMatchObject({ status: 'COMPLETED', autoCheckedOut: true });
    expect((await get(stale.id)).checkedOutAt?.getTime()).toBe(stale.endsAt.getTime());
    expect((await get(ghost.id)).status).toBe('NO_SHOW');
    expect((await get(live.id)).status).toBe('CHECKED_IN');
  });
  it('sesi lama user yang lewat waktu tidak menghalangi check-in baru', async () => {
    const { h, user } = await newUser(); const r = await newRoom(); const r2 = await newRoom();
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-s4`, roomId: r.id, userId: user.id, startsAt: at(-90), endsAt: at(-30), status: 'CHECKED_IN', checkedInAt: at(-89) } });
    expect((await call('POST', '/checkins', h, { roomId: r2.id })).statusCode).toBe(201);
  });
});
