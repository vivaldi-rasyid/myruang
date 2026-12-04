import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, Facility, Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeFacility, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let student: User, admin: User;
let sAuth: { authorization: string }, aAuth: { authorization: string };
let bA: Building, bB: Building;
let fProj: Facility, fAc: Facility;
let r1: Room, r2: Room, r3: Room, r4: Room;
const MIN = 60_000;
const at = (m: number) => new Date(Date.now() + m * MIN);

const get = (url: string, headers: Record<string, string> = sAuth) => app.inject({ method: 'GET', url: `/api/v1${url}`, headers });
const search = async (qs: string) => (await get(`/rooms?q=${TAG}&pageSize=100${qs}`)).json();
const nums = (res: { data: { number: string; building: { code: string } }[] }) => res.data.map((r) => `${r.building.code.slice(-1).toLowerCase()}${r.number}`).sort();
const statusOf = async (id: string) => (await get(`/rooms/${id}`)).json().status;

beforeAll(async () => {
  app = await buildTestApp();
  const db = app.prisma;
  student = await makeUser(db, 'rs');
  admin = await makeUser(db, 'ra', { role: 'ADMIN' });
  sAuth = (await login(app, emailOf('rs'))).auth;
  aAuth = (await login(app, emailOf('ra', 'ADMIN'))).auth;
  bA = await makeBuilding(db, 'a'); bB = await makeBuilding(db, 'b');
  fProj = await makeFacility(db, 'proyektor'); fAc = await makeFacility(db, 'ac');
  r1 = await makeRoom(db, bA.id, { number: '101', floor: 1, capacity: 30, facilityIds: [fProj.id, fAc.id] });
  r2 = await makeRoom(db, bA.id, { number: '201', floor: 2, capacity: 60, facilityIds: [fProj.id] });
  r3 = await makeRoom(db, bB.id, { number: '101', floor: 1, capacity: 10 });
  r4 = await makeRoom(db, bA.id, { number: '999', floor: 9, capacity: 99, isActive: false });
});
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('RBAC', () => {
  it('tanpa token → 401; token rusak → 401', async () => {
    for (const url of ['/rooms', `/rooms/${r1.id}`, '/buildings', '/facilities', '/me/saved-rooms', '/me/search-history']) {
      expect((await app.inject({ method: 'GET', url: `/api/v1${url}` })).statusCode).toBe(401);
    }
    expect((await get('/rooms', { authorization: 'Bearer abc.def.ghi' })).json().error.code).toBe('INVALID_TOKEN');
  });
  it('rute admin: tanpa token 401, mahasiswa 403', async () => {
    const body = { buildingId: bA.id, number: 'X1', floor: 1, capacity: 5 };
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/rooms', payload: body })).statusCode).toBe(401);
    for (const [m, u] of [['GET', '/admin/rooms'], ['POST', '/admin/rooms'], ['PUT', `/admin/rooms/${r1.id}`], ['DELETE', `/admin/rooms/${r1.id}`], ['POST', `/admin/rooms/${r1.id}/images`]] as const) {
      expect((await app.inject({ method: m, url: `/api/v1${u}`, headers: sAuth, payload: m === 'GET' ? undefined : body })).statusCode, `${m} ${u}`).toBe(403);
    }
  });
});

describe('pencarian & filter (FR-U01)', () => {
  it('menampilkan SEMUA status, ruangan nonaktif tersembunyi', async () => {
    const res = await search('');
    expect(nums(res)).toEqual(['a101', 'a201', 'b101']);
    expect(res.meta).toMatchObject({ total: 3, page: 1 });
    expect(res.data[0]).toMatchObject({ status: { status: 'AVAILABLE', source: null }, isSaved: false });
    expect(res.data.find((r: { id: string }) => r.id === r4.id)).toBeUndefined();
  });
  it('kombinasi filter: gedung (id & kode), lantai, kapasitas, fasilitas AND, teks', async () => {
    expect(nums(await search(`&building=${bA.id}`))).toEqual(['a101', 'a201']);
    expect(nums(await search(`&building=${bB.code.toLowerCase()}`))).toEqual(['b101']);
    expect(nums(await search('&floor=1'))).toEqual(['a101', 'b101']);
    expect(nums(await search('&minCapacity=30'))).toEqual(['a101', 'a201']);
    expect(nums(await search(`&facilities=${fProj.id}`))).toEqual(['a101', 'a201']);
    expect(nums(await search(`&facilities=${fProj.id}&facilities=${fAc.id}`))).toEqual(['a101']);
    expect(nums(await search(`&facilities[]=${fProj.id}&facilities[]=${fAc.id}`))).toEqual(['a101']);
    expect(nums(await search(`&facilities=${fProj.id},${fAc.id}`))).toEqual(['a101']);
    expect(nums(await search(`&building=${bA.id}&floor=2&minCapacity=50&facilities=${fProj.id}`))).toEqual(['a201']);
    expect(nums(await get(`/rooms?q=${encodeURIComponent(`${bA.code} 201`)}`).then((r) => r.json()))).toEqual(['a201']);
  });
  it('hasil kosong → data [] (bukan error)', async () => {
    const res = await search('&minCapacity=500');
    expect(res.data).toEqual([]);
    expect(res.meta.total).toBe(0);
    expect(res.meta.totalPages).toBe(1);
  });
  it('SQL injection dasar tidak berefek & tidak error', async () => {
    for (const evil of ["' OR '1'='1", "'; DROP TABLE rooms;--", '%27%20OR%201%3D1--', '\\']) {
      const r = await get(`/rooms?q=${encodeURIComponent(evil)}`);
      expect(r.statusCode, evil).toBe(200);
      expect(r.json().data).toEqual([]);
    }
    expect((await get(`/rooms?facilities=${encodeURIComponent("x' OR 1=1--")}`)).json().data).toEqual([]);
    expect((await get(`/rooms?building=${encodeURIComponent("' OR 1=1--")}`)).json().data).toEqual([]);
    expect(await app.prisma.room.count()).toBeGreaterThanOrEqual(4); // tabel utuh
  });
  it('validasi query → 400', async () => {
    expect((await get('/rooms?floor=abc')).json().error.code).toBe('VALIDATION_ERROR');
    expect((await get('/rooms?pageSize=1000')).statusCode).toBe(400);
    expect((await get('/rooms?onlyAvailable=mungkin')).statusCode).toBe(400);
  });
  it('paginasi & urutan kapasitas', async () => {
    const p1 = (await get(`/rooms?q=${TAG}&pageSize=2&sort=capacity&order=desc`)).json();
    expect(p1.data.map((r: { capacity: number }) => r.capacity)).toEqual([60, 30]);
    expect(p1.meta).toMatchObject({ total: 3, totalPages: 2, pageSize: 2 });
    const p = (await get(`/rooms?q=${TAG}&pageSize=2&page=2&sort=capacity&order=desc`)).json();
    expect(p.data.map((r: { capacity: number }) => r.capacity)).toEqual([10]);
    expect(p.meta.totalPages).toBe(2);
  });
  it('performa pada seed (20 ruangan) < 2 dtk', async () => {
    expect(await app.prisma.room.count({ where: { deletedAt: null } })).toBeGreaterThanOrEqual(20);
    const t = performance.now();
    const r = await get('/rooms?pageSize=100&minCapacity=1&onlyAvailable=true&q=a');
    expect(r.statusCode).toBe(200);
    expect(performance.now() - t).toBeLessThan(2000);
  });
});

describe('status turunan (A-8)', () => {
  it('default Available; prioritas Admin > check-in > manual > reservasi > kalender; TTL manual', async () => {
    expect(await statusOf(r1.id)).toMatchObject({ status: 'AVAILABLE', source: null });
    // kalender (30)
    const cal = await app.prisma.calendarConfig.create({ data: { provider: 'MOCK', externalId: `cal-${TAG}`, name: `Kal ${TAG}` } });
    await app.prisma.calendarEvent.create({ data: { calendarId: cal.id, roomId: r1.id, externalId: 'e1', title: 'Kuliah', startsAt: at(-10), endsAt: at(50) } });
    expect(await statusOf(r1.id)).toMatchObject({ status: 'RESERVED', source: 'CALENDAR' });
    // reservasi (40) > kalender
    const res = await app.prisma.reservation.create({ data: { code: `T5-${TAG}-1`, roomId: r1.id, userId: student.id, startsAt: at(-10), endsAt: at(50) } });
    expect(await statusOf(r1.id)).toMatchObject({ status: 'RESERVED', source: 'RESERVATION' });
    // manual (60) > reservasi
    await app.prisma.roomStatusEvent.create({ data: { roomId: r1.id, status: 'OCCUPIED', source: 'MANUAL', priority: 60, userId: student.id, startsAt: at(-5) } });
    expect(await statusOf(r1.id)).toMatchObject({ status: 'OCCUPIED', source: 'MANUAL' });
    // check-in (80) > manual
    await app.prisma.reservation.update({ where: { id: res.id }, data: { status: 'CHECKED_IN', checkedInAt: at(-8) } });
    await app.prisma.roomStatusEvent.create({ data: { roomId: r1.id, status: 'AVAILABLE', source: 'MANUAL', priority: 60, startsAt: at(-1) } });
    expect(await statusOf(r1.id)).toMatchObject({ status: 'OCCUPIED', source: 'CHECKIN' });
    // admin (100) > check-in
    await app.prisma.roomStatusEvent.create({ data: { roomId: r1.id, status: 'AVAILABLE', source: 'ADMIN', priority: 100, userId: admin.id, startsAt: at(-1), expiresAt: at(30) } });
    const s = await statusOf(r1.id);
    expect(s).toMatchObject({ status: 'AVAILABLE', source: 'ADMIN' });
    expect(new Date(s.until).getTime()).toBeGreaterThan(Date.now());
  });
  it('status manual kedaluwarsa setelah TTL 30 mnt → kembali ke turunan lain; event kedaluwarsa diabaikan', async () => {
    await app.prisma.roomStatusEvent.create({ data: { roomId: r2.id, status: 'OCCUPIED', source: 'MANUAL', priority: 60, startsAt: at(-40) } });
    expect(await statusOf(r2.id)).toMatchObject({ status: 'AVAILABLE', source: null });
    await app.prisma.roomStatusEvent.create({ data: { roomId: r2.id, status: 'OCCUPIED', source: 'ADMIN', priority: 100, startsAt: at(-60), expiresAt: at(-1) } });
    expect(await statusOf(r2.id)).toMatchObject({ status: 'AVAILABLE', source: null });
    await app.prisma.roomStatusEvent.create({ data: { roomId: r2.id, status: 'OCCUPIED', source: 'MANUAL', priority: 60, startsAt: at(-5) } });
    const s = await statusOf(r2.id);
    expect(s).toMatchObject({ status: 'OCCUPIED', source: 'MANUAL' });
    expect(new Date(s.until).getTime()).toBeGreaterThan(Date.now());
  });
  it('onlyAvailable menyaring ruangan tidak tersedia; tanpa filter tetap tampil', async () => {
    // r1 = AVAILABLE (admin), r2 = OCCUPIED (manual), r3 = AVAILABLE
    expect(nums(await search('&onlyAvailable=true'))).toEqual(['a101', 'b101']);
    const all = await search('&onlyAvailable=false');
    expect(nums(all)).toEqual(['a101', 'a201', 'b101']);
    expect(all.data.find((r: { id: string }) => r.id === r2.id).status.status).toBe('OCCUPIED');
    const only = await search('&onlyAvailable=true');
    expect(only.meta.total).toBe(2);
  });
});

describe('detail ruangan', () => {
  it('fasilitas, status, rentang sibuk; tanpa kode QR; 404 untuk id acak/nonaktif', async () => {
    await app.prisma.reservation.create({ data: { code: `T5-${TAG}-2`, roomId: r3.id, userId: student.id, startsAt: at(120), endsAt: at(180) } });
    const d = (await get(`/rooms/${r1.id}`)).json();
    expect(d.facilities.map((f: { name: string }) => f.name).sort()).toEqual([fAc.name, fProj.name]);
    expect(d.building.code).toBe(bA.code);
    expect(d.qrCode).toBeUndefined();
    expect(Array.isArray(d.images)).toBe(true);
    const d3 = (await get(`/rooms/${r3.id}`)).json();
    expect(d3.schedule).toHaveLength(1);
    expect(d3.schedule[0]).toMatchObject({ source: 'RESERVATION' });
    expect(JSON.stringify(d3.schedule)).not.toMatch(/user/i);
    expect((await get('/rooms/00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    expect((await get(`/rooms/${r4.id}`)).statusCode).toBe(404);
    expect((await get('/rooms/bukan-uuid')).statusCode).toBe(400);
  });
  it('gedung & fasilitas', async () => {
    const b = (await get('/buildings')).json().data;
    expect(b.find((x: { id: string }) => x.id === bA.id)).toMatchObject({ roomCount: 2 }); // r4 nonaktif tidak dihitung
    expect((await get('/facilities')).json().data.some((f: { id: string }) => f.id === fAc.id)).toBe(true);
  });
});

describe('saved rooms', () => {
  it('simpan (idempoten) → tampil di daftar & isSaved; hapus (idempoten)', async () => {
    const put = () => app.inject({ method: 'PUT', url: `/api/v1/me/saved-rooms/${r1.id}`, headers: sAuth });
    expect((await put()).json()).toEqual({ saved: true });
    expect((await put()).statusCode).toBe(200);
    const list = (await get('/me/saved-rooms')).json();
    expect(list.data.map((r: { id: string }) => r.id)).toEqual([r1.id]);
    expect(list.data[0]).toMatchObject({ isSaved: true });
    expect((await get(`/rooms/${r1.id}`)).json().isSaved).toBe(true);
    expect((await get(`/rooms?q=${TAG}`)).json().data.find((r: { id: string }) => r.id === r1.id).isSaved).toBe(true);
    expect((await get(`/rooms?q=${TAG}`, aAuth)).json().data.find((r: { id: string }) => r.id === r1.id).isSaved).toBe(false); // per pengguna
    const del = () => app.inject({ method: 'DELETE', url: `/api/v1/me/saved-rooms/${r1.id}`, headers: sAuth });
    expect((await del()).json()).toEqual({ saved: false });
    expect((await del()).statusCode).toBe(200);
    expect((await get('/me/saved-rooms')).json().data).toEqual([]);
  });
  it('ruangan tak ada / nonaktif → 404', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', r4.id]) {
      expect((await app.inject({ method: 'PUT', url: `/api/v1/me/saved-rooms/${id}`, headers: sAuth })).statusCode).toBe(404);
    }
  });
});

describe('riwayat pencarian', () => {
  it('tercatat dari q, tanpa duplikat (terbaru dulu), maks 20, hapus satu & semua', async () => {
    await app.prisma.searchHistory.deleteMany({ where: { userId: student.id } });
    await get('/rooms?q=aula'); await get('/rooms?q=Lab%20Komputer'); await get('/rooms?q=AULA');
    await get('/rooms?q=x'); // terlalu pendek, tidak dicatat
    await get('/rooms?floor=1'); // tanpa q
    await get('/rooms?q=zzz&page=2'); // bukan halaman 1
    let h = (await get('/me/search-history')).json().data;
    expect(h.map((x: { query: string }) => x.query)).toEqual(['AULA', 'Lab Komputer']);
    for (let i = 0; i < 25; i++) await get(`/rooms?q=kueri${i}`);
    h = (await get('/me/search-history')).json().data;
    expect(h).toHaveLength(20);
    expect(h[0].query).toBe('kueri24');
    expect((await get('/me/search-history', aAuth)).json().data.some((x: { query: string }) => x.query.startsWith('kueri'))).toBe(false); // per pengguna
    const one = await app.inject({ method: 'DELETE', url: `/api/v1/me/search-history/${h[0].id}`, headers: sAuth });
    expect(one.statusCode).toBe(200);
    expect((await app.inject({ method: 'DELETE', url: `/api/v1/me/search-history/${h[0].id}`, headers: sAuth })).statusCode).toBe(404);
    const all = await app.inject({ method: 'DELETE', url: '/api/v1/me/search-history', headers: sAuth });
    expect(all.json()).toEqual({ success: true, deleted: 19 });
    expect((await get('/me/search-history')).json().data).toEqual([]);
  });
});
