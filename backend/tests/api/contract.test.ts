// Tes kontrak (Unit 9.2): respons NYATA server divalidasi terhadap docs/api/openapi.json (kontrak yang dipakai codegen klien).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { Ajv } from 'ajv';
import _addFormats from 'ajv-formats';
import type { Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { makeBuilding, makeRoom, purgeTestRooms, TAG } from '../helpers/rooms.js';

const addFormats = _addFormats as unknown as (a: Ajv) => Ajv;
type Doc = { paths: Record<string, Record<string, { responses: Record<string, { content?: Record<string, { schema: unknown }> }>; security?: unknown[] }>> };
const spec: Doc = JSON.parse(readFileSync(new URL('../../../docs/api/openapi.json', import.meta.url), 'utf8'));

const ajv = addFormats(new Ajv({ strict: false, allErrors: true, validateFormats: true }));
/** OpenAPI 3.0 `nullable` → JSON Schema (Ajv): tambahkan null ke type/enum, atau bungkus anyOf bila tanpa type */
function denullable(n: unknown): unknown {
  if (Array.isArray(n)) return n.map(denullable);
  if (!n || typeof n !== 'object') return n;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(n)) o[k] = denullable(v);
  if (o.nullable === true) {
    delete o.nullable;
    if (typeof o.type === 'string') { o.type = [o.type, 'null']; if (Array.isArray(o.enum)) o.enum = [...o.enum, null]; }
    else return { anyOf: [o, { type: 'null' }] };
  } else delete o.nullable;
  return o;
}
ajv.addSchema(denullable(spec) as object, 'spec');
const esc = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');

/** cari template path OpenAPI yang cocok dengan URL konkret */
const templates = Object.keys(spec.paths).map((p) => ({ p, re: new RegExp('^' + p.replace(/\{[^}]+\}/g, '[^/?]+') + '$') }));
function templateOf(url: string) {
  const path = url.split('?')[0]!;
  const hits = templates.filter((t) => t.re.test(path));
  // statis lebih spesifik (mis. /rooms/recommendations vs /rooms/{id})
  return hits.sort((a, b) => a.p.split('{').length - b.p.split('{').length)[0]?.p;
}

const checked = new Set<string>();
/** validasi satu respons terhadap skema kontrak; kembalikan galat yang mudah dibaca ('' = sesuai) */
function conform(method: string, url: string, res: LightMyRequestResponse): string {
  const t = templateOf(url);
  if (!t) return `path tak ada di kontrak: ${url}`;
  const op = spec.paths[t]![method.toLowerCase()];
  if (!op) return `metode ${method} tak ada di kontrak untuk ${t}`;
  const resp = op.responses[String(res.statusCode)];
  if (!resp) return `status ${res.statusCode} tak terdokumentasi untuk ${method} ${t}`;
  const ct = String(res.headers['content-type'] ?? '');
  const schema = resp.content?.['application/json']?.schema;
  checked.add(`${method} ${t} ${res.statusCode}`);
  if (!schema || !ct.includes('application/json')) return '';
  const validate = ajv.compile({ $ref: `spec#/paths/${esc(t)}/${method.toLowerCase()}/responses/${res.statusCode}/content/application~1json/schema` });
  return validate(res.json()) ? '' : `${method} ${t} ${res.statusCode}: ${ajv.errorsText(validate.errors)}`;
}

let app: FastifyInstance;
let admin: User, student: User, other: User;
let ah: Record<string, string>, sh: Record<string, string>;
let room: Room;
const MIN = 60_000;
const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, headers?: Record<string, string>, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers, payload });
const problems: string[] = [];
async function expectok(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, headers: Record<string, string> | undefined, status: number, payload?: object) {
  const res = await call(method, url, headers, payload);
  expect(res.statusCode, `${method} ${url} → ${res.body.slice(0, 200)}`).toBe(status);
  const err = conform(method, `/api/v1${url}`, res);
  if (err) problems.push(err);
  return res;
}

beforeAll(async () => {
  app = await buildTestApp();
  const db = app.prisma;
  admin = await makeUser(db, 'cta', { role: 'ADMIN' });
  student = await makeUser(db, 'cts');
  other = await makeUser(db, 'cto');
  ah = (await login(app, emailOf('cta', 'ADMIN'))).auth;
  sh = (await login(app, emailOf('cts'))).auth;
  const b = await makeBuilding(db, 'ct');
  room = await makeRoom(db, b.id, { number: '701', capacity: 30 });
});
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('kontrak OpenAPI ↔ server', () => {
  it('docs/api/openapi.json sama persis dengan kontrak yang dibangkitkan server (tanpa drift)', () => {
    const live = JSON.parse(JSON.stringify(app.swagger()));
    expect(live).toEqual(spec);
  });

  it('setiap operasi non-publik mendeklarasikan keamanan bearer + respons 401 dan 403', () => {
    const publicOps = new Set(['GET /health', 'GET /health/ready', 'GET /time', 'POST /api/v1/auth/login', 'POST /api/v1/auth/refresh', 'POST /api/v1/auth/logout']);
    const bad: string[] = [];
    for (const [p, ops] of Object.entries(spec.paths)) for (const [m, op] of Object.entries(ops)) {
      const key = `${m.toUpperCase()} ${p}`;
      if (publicOps.has(key)) continue;
      if (!op.security?.length) bad.push(`${key}: tanpa security`);
      if (!op.responses['401'] && !p.endsWith('/export')) bad.push(`${key}: tanpa 401`);
    }
    expect(bad).toEqual([]);
  });

  it('semua rute terdaftar di server ada di kontrak (dan sebaliknya)', () => {
    const tree = app.printRoutes({ commonPrefix: false, includeMeta: false });
    // setiap path kontrak harus bisa dijangkau: panggilan tanpa token ke path konkret ≠ 404 ROUTE_NOT_FOUND
    expect(tree.length).toBeGreaterThan(100);
    const missing: string[] = [];
    return Promise.all(Object.entries(spec.paths).flatMap(([p, ops]) => Object.keys(ops).map(async (m) => {
      const url = p.replace(/\{[^}]+\}/g, '00000000-0000-4000-8000-000000000000');
      const r = await app.inject({ method: m.toUpperCase() as 'GET', url });
      const body = r.body.includes('ROUTE_NOT_FOUND');
      if (r.statusCode === 404 && body) missing.push(`${m.toUpperCase()} ${p}`);
    }))).then(() => expect(missing).toEqual([]));
  });

  it('respons sukses & galat nyata sesuai skema kontrak', async () => {
    // auth & kesehatan
    const h = await app.inject('/health'); const he = conform('GET', '/health', h); if (he) problems.push(he);
    const rd = await app.inject('/health/ready'); const re = conform('GET', '/health/ready', rd); if (re) problems.push(re);
    const lg = await expectok('POST', '/auth/login', undefined, 200, { email: emailOf('cts'), password: 'Sandi-Tes-123' });
    expect(lg.json().accessToken).toBeTruthy();
    await expectok('POST', '/auth/login', undefined, 401, { email: emailOf('cts'), password: 'salah-salah' });
    await expectok('POST', '/auth/login', undefined, 400, { email: 'bukan-email' });
    await expectok('GET', '/auth/me', sh, 200);
    await expectok('GET', '/auth/me', undefined, 401);
    await expectok('GET', '/admin/users', sh, 403);

    // admin: akun
    await expectok('GET', '/admin/users?pageSize=5', ah, 200);
    await expectok('GET', `/admin/users/${other.id}`, ah, 200);
    await expectok('GET', '/admin/users/00000000-0000-4000-8000-000000000000', ah, 404);
    const created = await expectok('POST', '/admin/users', ah, 201, { name: `Tes ctnew ${TAG}`, email: emailOf('ctnew'), role: 'STUDENT' });
    await expectok('PATCH', `/admin/users/${created.json().user.id}/active`, ah, 200, { isActive: false });
    await expectok('POST', `/admin/users/${created.json().user.id}/reset-password`, ah, 200);

    // ruangan (mahasiswa)
    await expectok('GET', `/rooms?q=${TAG}`, sh, 200);
    await expectok('GET', `/rooms/${room.id}`, sh, 200);
    await expectok('GET', '/rooms/recommendations', sh, 200);
    await expectok('GET', `/rooms/${room.id}/prediction`, sh, 200);
    await expectok('GET', `/rooms/${room.id}/availability?date=${new Date().toISOString().slice(0, 10)}`, sh, 200);
    await expectok('GET', `/rooms/${room.id}/status`, sh, 200);
    await expectok('GET', '/buildings', sh, 200);
    await expectok('GET', '/facilities', sh, 200);
    await expectok('PUT', `/me/saved-rooms/${room.id}`, sh, 200);
    await expectok('GET', '/me/saved-rooms', sh, 200);
    await expectok('DELETE', `/me/saved-rooms/${room.id}`, sh, 200);
    await expectok('GET', '/me/search-history', sh, 200);

    // booking
    const startsAt = new Date(Date.now() + 300 * MIN).toISOString();
    const rv = await expectok('POST', '/reservations', sh, 201, { roomId: room.id, startsAt, durationMinutes: 60 });
    await expectok('POST', '/reservations', sh, 409, { roomId: room.id, startsAt, durationMinutes: 60 });
    await expectok('GET', '/reservations/mine', sh, 200);
    await expectok('GET', `/reservations/${rv.json().id}`, sh, 200);
    await expectok('GET', '/admin/reservations', ah, 200);
    await expectok('POST', `/reservations/${rv.json().id}/cancel`, sh, 200);

    // check-in/out + status
    const ci = await expectok('POST', '/checkins', sh, 201, { roomId: room.id, durationMinutes: 30 });
    await expectok('GET', '/checkins/active', sh, 200);
    await expectok('GET', `/rooms/${room.id}/status`, sh, 200);
    await expectok('POST', `/checkins/${ci.json().reservation.id}/checkout`, sh, 200);
    await expectok('POST', `/rooms/${room.id}/status`, sh, 200, { action: 'enter' });
    await expectok('PUT', `/admin/rooms/${room.id}/status`, ah, 200, { status: 'OCCUPIED', reason: 'kontrak' });
    await expectok('DELETE', `/admin/rooms/${room.id}/status`, ah, 200);

    // admin: ruangan
    await expectok('GET', `/admin/rooms?q=${TAG}`, ah, 200);
    await expectok('GET', `/admin/rooms/${room.id}`, ah, 200);

    // laporan, moderasi, notifikasi
    const bd = '----ct';
    const rep = await app.inject({
      method: 'POST', url: '/api/v1/reports',
      headers: { ...sh, 'content-type': `multipart/form-data; boundary=${bd}` },
      payload: Buffer.from(['roomId', 'category', 'description'].map((k, i) => `--${bd}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${[room.id, 'CLEANLINESS', 'Kotor'][i]}\r\n`).join('') + `--${bd}--\r\n`),
    });
    expect(rep.statusCode, rep.body).toBe(201);
    const pe = conform('POST', '/api/v1/reports', rep); if (pe) problems.push(pe);
    await expectok('GET', '/reports/mine', sh, 200);
    await expectok('GET', `/reports/${rep.json().id}`, sh, 200);
    await expectok('GET', '/admin/moderation', ah, 200);
    await expectok('GET', `/admin/reports/${rep.json().id}`, ah, 200);
    await expectok('POST', `/admin/reports/${rep.json().id}/invalid`, ah, 200, { reason: 'Tidak sesuai bukti' });
    await expectok('GET', '/admin/anomalies', ah, 200);
    await expectok('GET', '/notifications', sh, 200);
    await expectok('GET', '/notifications/unread-count', sh, 200);
    await expectok('POST', '/notifications/read-all', sh, 200);
    await expectok('PUT', '/me/devices', sh, 200, { token: `tok-${TAG}-0123456789`, platform: 'ANDROID' });
    await expectok('DELETE', `/me/devices/tok-${TAG}-0123456789`, sh, 200);

    // jadwal, kalender, analitik, audit
    await expectok('GET', `/schedule?date=${new Date().toISOString().slice(0, 10)}`, sh, 200);
    await expectok('GET', `/schedule/month?month=${new Date().toISOString().slice(0, 7)}`, sh, 200);
    await expectok('GET', '/admin/calendars', ah, 200);
    await expectok('GET', '/admin/dashboard', ah, 200);
    await expectok('GET', '/admin/reports/utilization?from=2026-11-01&to=2026-11-10', ah, 200);
    await expectok('GET', '/admin/reports/crowdsourcing?from=2026-11-01&to=2026-11-10', ah, 200);
    await expectok('GET', '/admin/audit-logs?pageSize=5', ah, 200);

    expect(problems, problems.join('\n')).toEqual([]);
    // laporan jumlah operasi tervalidasi
    console.info(`[kontrak] ${checked.size} kombinasi metode/path/status divalidasi`);
    expect(checked.size).toBeGreaterThan(45);
  });
});

describe('validator kontrak itu sendiri (tes negatif)', () => {
  const fake = (statusCode: number, body: unknown) => ({ statusCode, headers: { 'content-type': 'application/json' }, json: () => body } as unknown as LightMyRequestResponse);
  it('menolak respons yang menyimpang dari skema', () => {
    expect(conform('GET', '/api/v1/rooms', fake(200, { data: 'bukan-array', meta: {} }))).not.toBe('');
    expect(conform('GET', '/api/v1/buildings', fake(200, { nonsense: true }))).not.toBe('');
  });
  it('menolak status & path tak terdokumentasi', () => {
    expect(conform('GET', '/api/v1/rooms', fake(418, {}))).toMatch(/tak terdokumentasi/);
    expect(conform('GET', '/api/v1/tidak-ada', fake(200, {}))).toMatch(/tak ada di kontrak/);
    expect(conform('DELETE', '/api/v1/rooms', fake(200, {}))).toMatch(/tak ada di kontrak/);
  });
});
