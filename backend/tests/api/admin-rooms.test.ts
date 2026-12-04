import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, Facility, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { PNG_1PX, TAG, makeBuilding, makeFacility, multipartBody, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let admin: User, student: User;
let aAuth: { authorization: string }, sAuth: { authorization: string };
let bA: Building, bB: Building;
let f1: Facility, f2: Facility;
const api = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => app.inject({ method, url: `/api/v1/admin/rooms${url}`, headers: aAuth, payload });
const body = (o: object = {}) => ({ buildingId: bA.id, number: '301', name: `Ruang ${TAG} baru`, floor: 3, capacity: 40, description: 'Ruang kelas', facilities: [{ facilityId: f1.id, quantity: 2 }], ...o });

beforeAll(async () => {
  app = await buildTestApp();
  admin = await makeUser(app.prisma, 'ara', { role: 'ADMIN' });
  student = await makeUser(app.prisma, 'ars');
  aAuth = (await login(app, emailOf('ara', 'ADMIN'))).auth;
  sAuth = (await login(app, emailOf('ars'))).auth;
  bA = await makeBuilding(app.prisma, 'a'); bB = await makeBuilding(app.prisma, 'b');
  f1 = await makeFacility(app.prisma, 'f1'); f2 = await makeFacility(app.prisma, 'f2');
});
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

let roomId: string;

describe('tambah ruangan', () => {
  it('berhasil: 201, kode QR otomatis & acak, fasilitas, audit tanpa data sensitif', async () => {
    const r = await api('POST', '', body());
    expect(r.statusCode).toBe(201);
    const room = r.json();
    roomId = room.id;
    expect(room.qrCode).toMatch(/^MRQ-[A-Za-z0-9_-]{16}$/);
    expect(room).toMatchObject({ number: '301', floor: 3, capacity: 40, isActive: true });
    expect(room.facilities).toEqual([{ id: f1.id, name: f1.name, icon: null, quantity: 2 }]);
    const r2 = await api('POST', '', body({ number: '302' }));
    expect(r2.json().qrCode).not.toBe(room.qrCode);
    const row = await app.prisma.auditLog.findFirst({ where: { action: 'room.create', entityId: roomId } });
    expect(row?.actorId).toBe(admin.id);
  });
  it('tercermin di aplikasi mahasiswa', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/v1/rooms/${roomId}`, headers: sAuth });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ number: '301', capacity: 40 });
    expect(r.json().qrCode).toBeUndefined();
  });
  it('validasi: kapasitas 0, lantai di luar rentang, nomor kosong, field wajib → 400', async () => {
    for (const bad of [{ capacity: 0 }, { floor: 99 }, { number: '' }, { capacity: 1.5 }, { buildingId: 'x' }]) {
      expect((await api('POST', '', body({ number: 'V1', ...bad }))).json().error.code, JSON.stringify(bad)).toBe('VALIDATION_ERROR');
    }
    expect((await api('POST', '', { number: 'V2' })).statusCode).toBe(400);
  });
  it('nomor ganda di gedung sama → 409; di gedung lain boleh; gedung/fasilitas tak ada → 400', async () => {
    expect((await api('POST', '', body())).json().error.code).toBe('ROOM_NUMBER_TAKEN');
    expect((await api('POST', '', body({ buildingId: bB.id }))).statusCode).toBe(201);
    expect((await api('POST', '', body({ number: 'V3', buildingId: '00000000-0000-4000-8000-000000000000' }))).json().error.code).toBe('BUILDING_NOT_FOUND');
    expect((await api('POST', '', body({ number: 'V4', facilities: [{ facilityId: '00000000-0000-4000-8000-000000000000' }] }))).json().error.code).toBe('FACILITY_NOT_FOUND');
    expect((await api('POST', '', body({ number: 'V5', facilities: [{ facilityId: f1.id }, { facilityId: f1.id }] }))).json().error.code).toBe('DUPLICATE_FACILITY');
  });
});

describe('daftar & ubah', () => {
  it('daftar admin: cari, filter aktif/nonaktif, kode QR terlihat', async () => {
    const all = (await api('GET', `?q=${TAG}&pageSize=100`)).json();
    expect(all.meta.total).toBe(3);
    expect(all.data[0].qrCode).toMatch(/^MRQ-/);
    expect((await api('GET', `?q=${TAG}&status=inactive`)).json().data).toEqual([]);
    expect((await api('GET', `/${roomId}`)).json().id).toBe(roomId);
    expect((await api('GET', '/00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
  });
  it('ubah parsial; fasilitas diganti seluruhnya; audit before/after', async () => {
    const r = await api('PUT', `/${roomId}`, { capacity: 55, facilities: [{ facilityId: f2.id, quantity: 1 }] });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ capacity: 55, number: '301' });
    expect(r.json().facilities.map((f: { id: string }) => f.id)).toEqual([f2.id]);
    const a = await app.prisma.auditLog.findFirst({ where: { action: 'room.update', entityId: roomId } });
    expect((a?.before as { capacity: number }).capacity).toBe(40);
    expect((a?.after as { capacity: number }).capacity).toBe(55);
    expect((await api('PUT', `/${roomId}`, {})).statusCode).toBe(400);
    expect((await api('PUT', `/${roomId}`, { capacity: -1 })).statusCode).toBe(400);
  });
  it('ubah nomor ke yang sudah dipakai → 409; nonaktif → hilang dari mahasiswa', async () => {
    const other = (await api('POST', '', body({ number: '303' }))).json();
    expect((await api('PUT', `/${other.id}`, { number: '301' })).json().error.code).toBe('ROOM_NUMBER_TAKEN');
    expect((await api('PUT', `/${other.id}`, { number: '303' })).statusCode).toBe(200); // nomor sendiri OK
    expect((await api('PUT', `/${other.id}`, { isActive: false })).json().isActive).toBe(false);
    expect((await app.inject({ method: 'GET', url: `/api/v1/rooms/${other.id}`, headers: sAuth })).statusCode).toBe(404);
    expect((await api('GET', `?q=${TAG}&status=inactive`)).json().data.map((x: { id: string }) => x.id)).toEqual([other.id]);
  });
});

describe('foto ruangan', () => {
  it('unggah PNG valid → tersimpan di disk, tersaji statis, tampil di detail; hapus → file hilang', async () => {
    const mp = multipartBody('apa-saja.png', 'image/png', PNG_1PX);
    const r = await app.inject({ method: 'POST', url: `/api/v1/admin/rooms/${roomId}/images`, headers: { ...aAuth, ...mp.headers }, payload: mp.payload });
    expect(r.statusCode).toBe(201);
    const img = r.json();
    expect(img.url).toMatch(new RegExp(`^/uploads/rooms/${roomId}/[0-9a-f-]{36}\\.png$`));
    expect(img.url).not.toContain('apa-saja'); // nama dari klien tidak dipakai
    const abs = path.join(config.uploadDir, img.url.slice('/uploads/'.length));
    expect(existsSync(abs)).toBe(true);
    const served = await app.inject({ method: 'GET', url: img.url });
    expect(served.statusCode).toBe(200);
    expect(served.rawPayload.equals(PNG_1PX)).toBe(true);
    const d = (await app.inject({ method: 'GET', url: `/api/v1/rooms/${roomId}`, headers: sAuth })).json();
    expect(d.images.map((i: { id: string }) => i.id)).toEqual([img.id]);
    expect((await app.inject({ method: 'GET', url: `/api/v1/rooms?q=${TAG}`, headers: sAuth })).json().data.find((x: { id: string }) => x.id === roomId).thumbnail).toBe(img.url);

    const del = await api('DELETE', `/${roomId}/images/${img.id}`);
    expect(del.json()).toEqual({ success: true });
    expect(existsSync(abs)).toBe(false);
    expect((await api('DELETE', `/${roomId}/images/${img.id}`)).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: img.url })).statusCode).toBe(404);
  });
  it('tipe palsu (teks berpura PNG), kosong, bukan multipart → 400', async () => {
    const fake = multipartBody('x.png', 'image/png', Buffer.from('<script>alert(1)</script>'));
    const r = await app.inject({ method: 'POST', url: `/api/v1/admin/rooms/${roomId}/images`, headers: { ...aAuth, ...fake.headers }, payload: fake.payload });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe('INVALID_IMAGE');
    const json = await app.inject({ method: 'POST', url: `/api/v1/admin/rooms/${roomId}/images`, headers: aAuth, payload: { a: 1 } });
    expect(json.json().error.code).toBe('INVALID_IMAGE');
    expect(await app.prisma.roomImage.count({ where: { roomId } })).toBe(0);
  });
  it('melebihi batas ukuran → 413, tidak ada yang tersimpan', async () => {
    const big = Buffer.concat([PNG_1PX, Buffer.alloc(Math.ceil(config.UPLOAD_MAX_MB * 1024 * 1024) + 1024)]);
    const mp = multipartBody('besar.png', 'image/png', big);
    const r = await app.inject({ method: 'POST', url: `/api/v1/admin/rooms/${roomId}/images`, headers: { ...aAuth, ...mp.headers }, payload: mp.payload });
    expect(r.statusCode).toBe(413);
    expect(r.json().error.message).toMatch(/terlalu besar/i);
    expect(await app.prisma.roomImage.count({ where: { roomId } })).toBe(0);
  });
  it('ruangan tak ada → 404; batas 10 foto → 409', async () => {
    const mp = multipartBody('a.png', 'image/png', PNG_1PX);
    const h = { ...aAuth, ...mp.headers };
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/rooms/00000000-0000-4000-8000-000000000000/images', headers: h, payload: mp.payload })).statusCode).toBe(404);
    for (let i = 0; i < 10; i++) expect((await app.inject({ method: 'POST', url: `/api/v1/admin/rooms/${roomId}/images`, headers: h, payload: mp.payload })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/rooms/${roomId}/images`, headers: h, payload: mp.payload })).json().error.code).toBe('IMAGE_LIMIT');
  });
});

describe('hapus ruangan', () => {
  it('soft delete: hilang dari mahasiswa & admin, booking mendatang dibatalkan, audit, nomor tetap tertahan', async () => {
    const room = (await api('POST', '', body({ number: '399' }))).json();
    const future = await app.prisma.reservation.create({ data: { code: `T5-${TAG}-d1`, roomId: room.id, userId: student.id, startsAt: new Date(Date.now() + 3_600_000), endsAt: new Date(Date.now() + 7_200_000) } });
    const r = await api('DELETE', `/${room.id}`);
    expect(r.json()).toEqual({ success: true, cancelledReservations: 1 });
    expect((await app.prisma.reservation.findUniqueOrThrow({ where: { id: future.id } })).status).toBe('CANCELLED');
    expect((await app.inject({ method: 'GET', url: `/api/v1/rooms/${room.id}`, headers: sAuth })).statusCode).toBe(404);
    expect((await api('GET', `/${room.id}`)).statusCode).toBe(404);
    expect((await api('DELETE', `/${room.id}`)).statusCode).toBe(404);
    expect((await app.prisma.room.findUnique({ where: { id: room.id } }))?.deletedAt).not.toBeNull();
    expect(await app.prisma.auditLog.count({ where: { action: 'room.delete', entityId: room.id } })).toBe(1);
    expect((await api('POST', '', body({ number: '399' }))).json().error.code).toBe('ROOM_NUMBER_TAKEN');
  });
});
