import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildTestApp } from '../helpers/app.js';
import { PW, RUN, emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';

let app: FastifyInstance;
let admin: Awaited<ReturnType<typeof makeUser>>;
let auth: { authorization: string };
const api = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url: `/api/v1/admin/users${url}`, headers: auth, payload });

beforeAll(async () => {
  app = await buildTestApp();
  admin = await makeUser(app.prisma, 'root', { role: 'ADMIN' });
  auth = (await login(app, emailOf('root', 'ADMIN'))).auth;
});
afterAll(async () => { await purgeTestUsers(app.prisma); await app.close(); });

describe('tambah akun', () => {
  it('sandi kosong → dibuat otomatis, ditampilkan sekali, wajib diganti saat masuk pertama', async () => {
    const r = await api('POST', '', { name: 'Budi Tes', email: emailOf('new1'), nimNip: `T${RUN}` });
    expect(r.statusCode).toBe(201);
    const { user, temporaryPassword } = r.json();
    expect(temporaryPassword).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(user).toMatchObject({ role: 'STUDENT', isActive: true, mustChangePassword: true });
    expect((await login(app, emailOf('new1'), temporaryPassword)).res.statusCode).toBe(200);
  });
  it('sandi dari admin dipakai & tidak dikembalikan', async () => {
    const r = await api('POST', '', { name: 'Citra Tes', email: emailOf('new2'), password: 'Awal-Sandi-12' });
    expect(r.json().temporaryPassword).toBeUndefined();
    expect((await login(app, emailOf('new2'), 'Awal-Sandi-12')).res.statusCode).toBe(200);
  });
  it('email ganda → 409; domain luar → 400; admin berdomain mahasiswa → 400; validasi', async () => {
    expect((await api('POST', '', { name: 'Dobel', email: emailOf('new1') })).json().error.code).toBe('ALREADY_EXISTS');
    expect((await api('POST', '', { name: 'Luar', email: `x-${RUN}@gmail.com` })).json().error.code).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
    expect((await api('POST', '', { name: 'Adm Mhs', email: emailOf('new3'), role: 'ADMIN' })).json().error.code).toBe('ADMIN_EMAIL_DOMAIN');
    expect((await api('POST', '', { name: 'A', email: 'bukan-email' })).statusCode).toBe(400);
    expect((await api('POST', '', { name: 'Lemah', email: emailOf('new4'), password: 'abc' })).statusCode).toBe(400);
  });
  it('email dinormalisasi huruf kecil', async () => {
    const r = await api('POST', '', { name: 'Kapital', email: emailOf('new5').toUpperCase() });
    expect(r.statusCode).toBe(201);
    expect(r.json().user.email).toBe(emailOf('new5'));
  });
  it('audit log tercatat tanpa data sensitif', async () => {
    const row = await app.prisma.auditLog.findFirst({ where: { action: 'user.create', actorId: admin.id }, orderBy: { createdAt: 'desc' } });
    expect(row).toBeTruthy();
    expect(JSON.stringify(row)).not.toMatch(/password|\$2[aby]\$/i);
  });
});

describe('daftar & detail', () => {
  it('filter q/role/status, urutan & halaman', async () => {
    await makeUser(app.prisma, 'lst-off', { isActive: false });
    const base = `?q=${encodeURIComponent(`${RUN}`)}`; // semua nama/email uji memuat RUN
    const all = (await api('GET', `${base}&pageSize=100`)).json();
    expect(all.meta.total).toBeGreaterThanOrEqual(5);
    const off = (await api('GET', `${base}&status=inactive`)).json();
    expect(off.data.every((x: { isActive: boolean }) => !x.isActive)).toBe(true);
    expect(off.data.length).toBeGreaterThanOrEqual(1);
    const adm = (await api('GET', `${base}&role=ADMIN`)).json();
    expect(adm.data.every((x: { role: string }) => x.role === 'ADMIN')).toBe(true);
    const p1 = (await api('GET', `${base}&pageSize=2&page=1&sort=createdAt&order=desc`)).json();
    expect(p1.data).toHaveLength(2);
    expect(p1.meta).toMatchObject({ page: 1, pageSize: 2, totalPages: Math.ceil(p1.meta.total / 2) });
    expect(JSON.stringify(p1)).not.toMatch(/passwordHash/);
  });
  it('detail & 404 untuk id tak ada', async () => {
    expect((await api('GET', `/${admin.id}`)).json().email).toBe(emailOf('root', 'ADMIN'));
    expect((await api('GET', '/00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    expect((await api('GET', '/bukan-uuid')).statusCode).toBe(400);
  });
});

describe('ubah akun', () => {
  it('ubah nama/NIM; email tidak bisa diubah; body kosong ditolak', async () => {
    const u = await makeUser(app.prisma, 'upd');
    const r = await api('PUT', `/${u.id}`, { name: 'Nama Baru', nimNip: `N${RUN}` });
    expect(r.json()).toMatchObject({ name: 'Nama Baru', nimNip: `N${RUN}`, email: u.email });
    expect((await api('PUT', `/${u.id}`, {})).statusCode).toBe(400);
  });
  it('tidak boleh mengubah peran sendiri; ubah peran lain mencabut sesinya', async () => {
    expect((await api('PUT', `/${admin.id}`, { role: 'STUDENT' })).statusCode).toBe(403);
    const t = await makeUser(app.prisma, 'prom', { role: 'ADMIN' });
    const { auth: tAuth, body } = await login(app, emailOf('prom', 'ADMIN'));
    const r = await api('PUT', `/${t.id}`, { role: 'STUDENT' });
    expect(r.json().role).toBe('STUDENT');
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: body.refreshToken } })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/v1/admin/users', headers: tAuth })).statusCode).toBe(403); // peran baru berlaku seketika
  });
});

describe('nonaktifkan / aktifkan', () => {
  it('nonaktif: tidak bisa login, sesi dicabut, booking mendatang dibatalkan; aktif lagi → bisa login', async () => {
    const u = await makeUser(app.prisma, 'deact');
    const { body } = await login(app, emailOf('deact'));
    const room = await app.prisma.room.findFirstOrThrow();
    const future = await app.prisma.reservation.create({ data: { code: `T5-${RUN}-d`, roomId: room.id, userId: u.id, startsAt: new Date(Date.UTC(2033, 5, 1, 1)), endsAt: new Date(Date.UTC(2033, 5, 1, 2)) } });
    const r = await api('PATCH', `/${u.id}/active`, { isActive: false });
    expect(r.json()).toMatchObject({ user: { isActive: false }, cancelledReservations: 1 });
    expect((await app.prisma.reservation.findUniqueOrThrow({ where: { id: future.id } })).status).toBe('CANCELLED');
    expect((await login(app, emailOf('deact'))).body.error.code).toBe('ACCOUNT_DISABLED');
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: body.refreshToken } })).statusCode).toBe(401);
    expect((await api('PATCH', `/${u.id}/active`, { isActive: true })).json().user.isActive).toBe(true);
    expect((await login(app, emailOf('deact'))).res.statusCode).toBe(200);
  });
  it('tidak boleh menonaktifkan akun sendiri', async () => {
    expect((await api('PATCH', `/${admin.id}/active`, { isActive: false })).statusCode).toBe(403);
  });
});

describe('reset sandi & hapus', () => {
  it('reset: sandi lama mati, sandi sementara berlaku & wajib diganti', async () => {
    const u = await makeUser(app.prisma, 'rst');
    const r = await api('POST', `/${u.id}/reset-password`);
    const tmp = r.json().temporaryPassword;
    expect(tmp).toHaveLength(12);
    expect((await login(app, emailOf('rst'), PW)).res.statusCode).toBe(401);
    const l = await login(app, emailOf('rst'), tmp);
    expect(l.body.user.mustChangePassword).toBe(true);
    expect((await app.inject({ url: '/api/v1/admin/users', headers: l.auth })).json().error.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });
  it('hapus = soft delete: hilang dari daftar/detail, tidak bisa login, email bisa dipakai ulang, audit menyimpan email asli', async () => {
    const u = await makeUser(app.prisma, 'del');
    expect((await api('DELETE', `/${u.id}`)).json()).toMatchObject({ success: true });
    expect((await api('GET', `/${u.id}`)).statusCode).toBe(404);
    expect((await api('GET', `?q=${encodeURIComponent(u.name)}`)).json().data).toHaveLength(0);
    expect((await login(app, emailOf('del'))).res.statusCode).toBe(401);
    expect((await app.prisma.user.findUniqueOrThrow({ where: { id: u.id } })).deletedAt).toBeTruthy();
    expect((await api('POST', '', { name: 'Pakai Ulang', email: emailOf('del') })).statusCode).toBe(201);
    const log = await app.prisma.auditLog.findFirstOrThrow({ where: { action: 'user.delete', entityId: u.id } });
    expect(JSON.stringify(log.before)).toContain(emailOf('del'));
  });
  it('tidak boleh menghapus akun sendiri', async () => {
    expect((await api('DELETE', `/${admin.id}`)).statusCode).toBe(403);
  });
});
