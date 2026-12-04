import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { SignJWT } from 'jose';
import { buildTestApp } from '../helpers/app.js';
import { PW, RUN, emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';

let app: FastifyInstance;
let u: Awaited<ReturnType<typeof makeUser>>;
const post = (url: string, payload: object, headers: Record<string, string> = {}) => app.inject({ method: 'POST', url: `/api/v1${url}`, payload, headers });

beforeAll(async () => {
  app = await buildTestApp();
  u = await makeUser(app.prisma, 'stu');
  await makeUser(app.prisma, 'off', { isActive: false });
  await makeUser(app.prisma, 'tmp', { mustChange: true });
  await makeUser(app.prisma, 'adm', { role: 'ADMIN' });
});
afterAll(async () => { await purgeTestUsers(app.prisma); await app.close(); });

describe('login', () => {
  it('sukses → token + profil tanpa data sensitif; lastLoginAt terisi', async () => {
    const { res, body } = await login(app, emailOf('stu'));
    expect(res.statusCode).toBe(200);
    expect(body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900, user: { email: emailOf('stu'), role: 'STUDENT' } });
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    expect(body.user.lastLoginAt).toBeTruthy();
  });
  it('email tidak peka huruf besar/kecil', async () => {
    expect((await login(app, emailOf('stu').toUpperCase())).res.statusCode).toBe(200);
  });
  it('sandi salah & email tak terdaftar → respons identik (tidak membocorkan akun)', async () => {
    const a = await login(app, emailOf('stu'), 'salah-total-1');
    const b = await login(app, `nope-${RUN}@student.telkomuniversity.ac.id`, 'salah-total-1');
    expect(a.res.statusCode).toBe(401); expect(b.res.statusCode).toBe(401);
    expect(a.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(a.body.error.message).toBe(b.body.error.message);
  });
  it('akun nonaktif → 403 ACCOUNT_DISABLED', async () => {
    const r = await login(app, emailOf('off'));
    expect(r.res.statusCode).toBe(403);
    expect(r.body.error.code).toBe('ACCOUNT_DISABLED');
  });
  it('validasi body', async () => {
    expect((await post('/auth/login', { email: 'a' })).statusCode).toBe(400);
  });
  it('rate limit per IP+email → 429 RATE_LIMITED', async () => {
    const a = await buildTestApp({ loginRateMax: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await a.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: emailOf('rl'), password: 'x' } })).statusCode);
    expect(codes).toEqual([401, 401, 401, 429, 429]);
    const other = await a.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: emailOf('rl2'), password: 'x' } });
    expect(other.statusCode).toBe(401); // email lain tidak ikut terblokir
    await a.close();
  });
});

describe('akses token', () => {
  it('tanpa/ rusak/ salah tanda tangan → 401', async () => {
    expect((await app.inject('/api/v1/auth/me')).statusCode).toBe(401);
    const bad = await app.inject({ url: '/api/v1/auth/me', headers: { authorization: 'Bearer xxx.yyy.zzz' } });
    expect(bad.json().error.code).toBe('INVALID_TOKEN');
    const forged = await new SignJWT({ role: 'ADMIN' }).setProtectedHeader({ alg: 'HS256' }).setSubject(u.id).setIssuer('myruang').setExpirationTime('5m').sign(new TextEncoder().encode('bukan-secret-yang-benar-0123456'));
    expect((await app.inject({ url: '/api/v1/auth/me', headers: { authorization: `Bearer ${forged}` } })).statusCode).toBe(401);
  });
  it('GET /auth/me dengan token valid', async () => {
    const { auth } = await login(app, emailOf('stu'));
    const r = await app.inject({ url: '/api/v1/auth/me', headers: auth });
    expect(r.statusCode).toBe(200);
    expect(r.json().id).toBe(u.id);
  });
  it('akun dinonaktifkan → token yang sudah terbit langsung ditolak', async () => {
    const x = await makeUser(app.prisma, 'late');
    const { auth } = await login(app, emailOf('late'));
    await app.prisma.user.update({ where: { id: x.id }, data: { isActive: false } });
    const r = await app.inject({ url: '/api/v1/auth/me', headers: auth });
    expect(r.statusCode).toBe(401);
    expect(r.json().error.code).toBe('ACCOUNT_DISABLED');
  });
  it('mahasiswa tidak bisa akses /admin (403), tanpa token 401', async () => {
    const { auth } = await login(app, emailOf('stu'));
    expect((await app.inject({ url: '/api/v1/admin/users', headers: auth })).statusCode).toBe(403);
    expect((await app.inject('/api/v1/admin/users')).statusCode).toBe(401);
  });
  it('sandi sementara: hanya /auth/me & ganti sandi yang boleh', async () => {
    const { auth } = await login(app, emailOf('tmp'));
    expect((await app.inject({ url: '/api/v1/auth/me', headers: auth })).statusCode).toBe(200);
    const blocked = await app.inject({ url: '/api/v1/admin/users', headers: auth });
    expect(blocked.json().error.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });
});

describe('refresh & logout', () => {
  it('rotasi: token baru valid, token lama dipakai ulang → TOKEN_REUSED & seluruh family dicabut', async () => {
    const { body } = await login(app, emailOf('stu'));
    const r1 = await post('/auth/refresh', { refreshToken: body.refreshToken });
    expect(r1.statusCode).toBe(200);
    const next = r1.json();
    expect(next.refreshToken).not.toBe(body.refreshToken);
    const reuse = await post('/auth/refresh', { refreshToken: body.refreshToken });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error.code).toBe('TOKEN_REUSED');
    const after = await post('/auth/refresh', { refreshToken: next.refreshToken });
    expect(after.statusCode).toBe(401); // family sudah dicabut
  });
  it('refresh token acak → 401 INVALID_TOKEN', async () => {
    const r = await post('/auth/refresh', { refreshToken: 'a'.repeat(43) });
    expect(r.json().error.code).toBe('INVALID_TOKEN');
  });
  it('refresh kedaluwarsa → 401 TOKEN_EXPIRED', async () => {
    const { body } = await login(app, emailOf('stu'));
    await app.prisma.refreshToken.updateMany({ where: { userId: u.id, revokedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await post('/auth/refresh', { refreshToken: body.refreshToken })).json().error.code).toBe('TOKEN_EXPIRED');
  });
  it('logout mencabut sesi', async () => {
    const { body } = await login(app, emailOf('stu'));
    expect((await post('/auth/logout', { refreshToken: body.refreshToken })).statusCode).toBe(200);
    expect((await post('/auth/refresh', { refreshToken: body.refreshToken })).statusCode).toBe(401);
  });
  it('token disimpan sebagai hash, bukan plaintext', async () => {
    const { body } = await login(app, emailOf('stu'));
    expect(await app.prisma.refreshToken.count({ where: { tokenHash: body.refreshToken } })).toBe(0);
  });
});

describe('ganti kata sandi', () => {
  it('validasi kebijakan, sandi lama salah, lalu sukses: sesi lama dicabut & sandi baru berlaku', async () => {
    const x = await makeUser(app.prisma, 'chg');
    const { body, auth } = await login(app, emailOf('chg'));
    const url = '/api/v1/auth/change-password';
    const weak = await app.inject({ method: 'POST', url, headers: auth, payload: { currentPassword: PW, newPassword: 'abcdefgh' } });
    expect(weak.statusCode).toBe(400);
    const wrong = await app.inject({ method: 'POST', url, headers: auth, payload: { currentPassword: 'salah-1234', newPassword: 'Baru-Sandi-456' } });
    expect(wrong.json().error.code).toBe('WRONG_PASSWORD');
    const ok = await app.inject({ method: 'POST', url, headers: auth, payload: { currentPassword: PW, newPassword: 'Baru-Sandi-456' } });
    expect(ok.statusCode).toBe(200);
    expect((await post('/auth/refresh', { refreshToken: body.refreshToken })).statusCode).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: ok.json().refreshToken })).statusCode).toBe(200);
    expect((await login(app, emailOf('chg'), PW)).res.statusCode).toBe(401);
    expect((await login(app, emailOf('chg'), 'Baru-Sandi-456')).res.statusCode).toBe(200);
    expect(x.id).toBeTruthy();
  });
  it('akun bersandi sementara boleh ganti sandi, lalu akses penuh', async () => {
    const { auth } = await login(app, emailOf('tmp'));
    const ok = await app.inject({ method: 'POST', url: '/api/v1/auth/change-password', headers: auth, payload: { currentPassword: PW, newPassword: 'Sandi-Permanen-9' } });
    expect(ok.statusCode).toBe(200);
    expect((await app.prisma.user.findUnique({ where: { email: emailOf('tmp') } }))!.mustChangePassword).toBe(false);
  });
});
