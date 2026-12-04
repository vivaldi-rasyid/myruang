import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { User } from '@prisma/client';
import { writeAudit } from '../../src/lib/audit.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';

let app: FastifyInstance;
let adm: User;
let sh: Record<string, string>, ah: Record<string, string>;
const call = (url: string, h?: Record<string, string>) => app.inject({ method: 'GET', url: `/api/v1${url}`, headers: h });

beforeAll(async () => {
  app = await buildTestApp();
  await makeUser(app.prisma, 'au1');
  adm = await makeUser(app.prisma, 'aua', { role: 'ADMIN' });
  sh = (await login(app, emailOf('au1'))).auth;
  ah = (await login(app, emailOf('aua', 'ADMIN'))).auth;
  // entity_id = id admin uji → ikut terhapus oleh purgeTestUsers
  await writeAudit(app.prisma, { actorId: adm.id, action: 'zz7d.alpha', entityType: 'Room', entityId: adm.id, before: { n: 1 }, after: { n: 2 }, ip: '10.0.0.1' });
  await writeAudit(app.prisma, { actorId: adm.id, action: 'zz7d.beta', entityType: 'User', entityId: adm.id });
});
afterAll(async () => { await purgeTestUsers(app.prisma); await app.close(); });

describe('GET /admin/audit-logs', () => {
  it('401 tanpa token, 403 mahasiswa', async () => {
    expect((await call('/admin/audit-logs')).statusCode).toBe(401);
    expect((await call('/admin/audit-logs', sh)).statusCode).toBe(403);
  });

  it('filter awalan aksi + admin; terbaru dulu; memuat pelaku, before/after, ip', async () => {
    const r = await call(`/admin/audit-logs?action=zz7d.&actorId=${adm.id}`, ah);
    expect(r.statusCode).toBe(200);
    const j = r.json();
    expect(j.meta.total).toBe(2);
    expect(j.data.map((x: { action: string }) => x.action)).toEqual(['zz7d.beta', 'zz7d.alpha']);
    const alpha = j.data[1];
    expect(alpha.actor).toMatchObject({ id: adm.id, name: adm.name });
    expect(alpha).toMatchObject({ entityType: 'Room', before: { n: 1 }, after: { n: 2 }, ip: '10.0.0.1' });
    expect(j.data[0].before).toBeNull();
    expect(JSON.stringify(j)).not.toMatch(/passwordHash|password_hash/);
  });

  it('awalan spesifik + paginasi', async () => {
    const j = (await call(`/admin/audit-logs?action=zz7d.alpha&pageSize=1`, ah)).json();
    expect(j.meta).toMatchObject({ total: 1, pageSize: 1, totalPages: 1 });
  });

  it('rentang tanggal WIB: hari ini memuat, kemarin tidak; rentang terbalik → 400', async () => {
    const wibToday = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    const y = new Date(Date.now() + 7 * 3_600_000 - 86_400_000).toISOString().slice(0, 10);
    expect((await call(`/admin/audit-logs?action=zz7d.&from=${wibToday}&to=${wibToday}`, ah)).json().meta.total).toBe(2);
    expect((await call(`/admin/audit-logs?action=zz7d.&from=${y}&to=${y}`, ah)).json().meta.total).toBe(0);
    expect((await call('/admin/audit-logs?from=2026-11-10&to=2026-11-01', ah)).json().error.code).toBe('INVALID_RANGE');
    expect((await call('/admin/audit-logs?from=kemarin', ah)).statusCode).toBe(400);
  });
});
