import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { PNG_1PX, TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let adm: User;
let aa: Record<string, string>;
let b: Building;
let rooms: Room[] = [];
let n = 0, u = 0;
const call = (m: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, h: Record<string, string> | undefined, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
const newRoom = async () => { const r = await makeRoom(app.prisma, b.id, { number: `P${++n}` }); rooms.push(r); return r; };
const newUser = async () => { const tag = `rp${++u}`; const user = await makeUser(app.prisma, tag); return { user, h: (await login(app, emailOf(tag))).auth }; };

/** multipart/form-data dengan field teks + foto opsional */
function form(fields: Record<string, string>, photo?: { data: Buffer; type?: string; name?: string }) {
  const bd = `----rp${Date.now()}${Math.random().toString(16).slice(2)}`;
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  if (photo) parts.push(Buffer.concat([Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="photo"; filename="${photo.name ?? 'x.png'}"\r\nContent-Type: ${photo.type ?? 'image/png'}\r\n\r\n`), photo.data, Buffer.from('\r\n')]));
  parts.push(Buffer.from(`--${bd}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { 'content-type': `multipart/form-data; boundary=${bd}` } };
}
const send = (h: Record<string, string>, fields: Record<string, string>, photo?: Parameters<typeof form>[1]) => {
  const f = form(fields, photo);
  return app.inject({ method: 'POST', url: '/api/v1/reports', headers: { ...h, ...f.headers }, payload: f.payload });
};

beforeAll(async () => {
  app = await buildTestApp();
  adm = await makeUser(app.prisma, 'rpa', { role: 'ADMIN' });
  aa = (await login(app, emailOf('rpa', 'ADMIN'))).auth;
  b = await makeBuilding(app.prisma, 'rp');
});
afterAll(async () => {
  await app.prisma.notification.deleteMany({ where: { user: { email: { startsWith: `t5-` }, role: 'ADMIN' }, title: 'Laporan baru', body: { contains: TAG } } });
  await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close();
});

describe('kirim laporan (FR-U05)', () => {
  it('dengan foto: 201 PENDING, foto tersimpan & tersaji; tampil di "laporan saya"; admin diberi notifikasi', async () => {
    const { h } = await newUser(); const r = await newRoom();
    const res = await send(h, { roomId: r.id, category: 'STATUS_MISMATCH', claimedStatus: 'OCCUPIED', description: 'Ada kelas tapi tertulis Tersedia' }, { data: PNG_1PX });
    expect(res.statusCode).toBe(201);
    const j = res.json();
    expect(j).toMatchObject({ status: 'PENDING', category: 'STATUS_MISMATCH', claimedStatus: 'OCCUPIED', adminNote: null, room: { id: r.id } });
    expect(j.code).toMatch(/^RP-\d{5}$/);
    expect(j.photoUrl).toMatch(/^\/uploads\/reports\/[0-9a-f-]{36}\.png$/);
    expect(existsSync(path.join(config.uploadDir, j.photoUrl.slice('/uploads/'.length)))).toBe(true);
    const served = await app.inject({ method: 'GET', url: j.photoUrl });
    expect(served.rawPayload.equals(PNG_1PX)).toBe(true);
    expect((await call('GET', '/reports/mine', h)).json().data.map((x: { id: string }) => x.id)).toEqual([j.id]);
    expect((await call('GET', `/reports/${j.id}`, h)).statusCode).toBe(200);
    const note = await app.prisma.notification.findFirst({ where: { userId: adm.id, type: 'ADMIN_ALERT', data: { path: ['reportId'], equals: j.id } } });
    expect(note).toBeTruthy();
    await app.prisma.notification.deleteMany({ where: { data: { path: ['reportId'], equals: j.id } } });
  });
  it('tanpa foto OK (foto opsional, A-10); laporan orang lain tidak terlihat', async () => {
    const a = await newUser(); const o = await newUser(); const r = await newRoom();
    const res = await send(a.h, { roomId: r.id, category: 'CLEANLINESS' });
    expect(res.statusCode).toBe(201);
    expect(res.json().photoUrl).toBeNull();
    expect((await call('GET', `/reports/${res.json().id}`, o.h)).statusCode).toBe(404);
    expect((await call('GET', '/reports/mine', o.h)).json().data).toEqual([]);
  });
  it('validasi: status tidak sesuai tanpa claimedStatus, OTHER tanpa deskripsi, kategori salah, ruangan tak ada, bukan multipart', async () => {
    const { h } = await newUser(); const r = await newRoom();
    const err = async (fields: Record<string, string>) => (await send(h, fields)).json().error;
    expect((await err({ roomId: r.id, category: 'STATUS_MISMATCH' })).details[0].path).toBe('claimedStatus');
    expect((await err({ roomId: r.id, category: 'OTHER' })).details[0].path).toBe('description');
    expect((await err({ roomId: r.id, category: 'CLEANLINESS', claimedStatus: 'OCCUPIED' })).code).toBe('VALIDATION_ERROR');
    expect((await err({ roomId: r.id, category: 'TERBANG' })).code).toBe('VALIDATION_ERROR');
    expect((await err({ roomId: 'x', category: 'OTHER' })).code).toBe('VALIDATION_ERROR');
    expect((await send(h, { roomId: '00000000-0000-4000-8000-000000000000', category: 'CLEANLINESS' })).statusCode).toBe(404);
    expect((await call('POST', '/reports', h, { roomId: r.id })).json().error.code).toBe('BAD_REQUEST');
  });
  it('foto palsu (teks) → 400; foto terlalu besar → 413; keduanya tidak membuat laporan/file', async () => {
    const { h } = await newUser(); const r = await newRoom();
    const bad = await send(h, { roomId: r.id, category: 'CLEANLINESS' }, { data: Buffer.from('<script>1</script>') });
    expect(bad.json().error.code).toBe('INVALID_IMAGE');
    const big = await send(h, { roomId: r.id, category: 'CLEANLINESS' }, { data: Buffer.concat([PNG_1PX, Buffer.alloc(Math.ceil(config.UPLOAD_MAX_MB * 1024 * 1024) + 1024)]) });
    expect(big.statusCode).toBe(413);
    expect((await call('GET', '/reports/mine', h)).json().data).toEqual([]);
  });
  it('duplikat serupa yang menunggu → 409; maks 5 menunggu → 409; tanpa login 401', async () => {
    const { h } = await newUser(); const r = await newRoom();
    expect((await send(h, { roomId: r.id, category: 'CLEANLINESS' })).statusCode).toBe(201);
    expect((await send(h, { roomId: r.id, category: 'CLEANLINESS' })).json().error.code).toBe('DUPLICATE_REPORT');
    for (const c of ['FACILITY_DAMAGE', 'OTHER']) expect((await send(h, { roomId: r.id, category: c, description: 'AC bocor menetes' })).statusCode).toBe(201);
    const r2 = await newRoom();
    for (const c of ['CLEANLINESS', 'FACILITY_DAMAGE']) expect((await send(h, { roomId: r2.id, category: c, description: 'Lampu mati total' })).statusCode).toBe(201);
    expect((await send(h, { roomId: r2.id, category: 'OTHER', description: 'Lainnya lagi' })).json().error.code).toBe('REPORT_LIMIT');
    expect((await app.inject({ method: 'POST', url: '/api/v1/reports', headers: form({}).headers, payload: form({}).payload })).statusCode).toBe(401);
  });
  it('batalkan laporan sendiri selama PENDING → hilang + foto terhapus; sudah ditinjau → 409', async () => {
    const { h } = await newUser(); const r = await newRoom();
    const rep = (await send(h, { roomId: r.id, category: 'CLEANLINESS' }, { data: PNG_1PX })).json();
    const file = path.join(config.uploadDir, rep.photoUrl.slice('/uploads/'.length));
    expect(existsSync(file)).toBe(true);
    expect((await call('DELETE', `/reports/${rep.id}`, h)).json()).toEqual({ success: true });
    expect(existsSync(file)).toBe(false);
    expect((await call('GET', `/reports/${rep.id}`, h)).statusCode).toBe(404);
    const r2 = await newRoom();
    const rep2 = (await send(h, { roomId: r2.id, category: 'CLEANLINESS' })).json();
    await call('POST', `/admin/reports/${rep2.id}/valid`, aa, {});
    expect((await call('DELETE', `/reports/${rep2.id}`, h)).json().error.code).toBe('ALREADY_REVIEWED');
  });
});

describe('moderasi (FR-A02)', () => {
  it('RBAC: mahasiswa 403, tanpa token 401', async () => {
    const { h } = await newUser();
    for (const [m, url] of [['GET', '/admin/moderation'], ['GET', '/admin/anomalies']] as const) {
      expect((await call(m, url, h)).statusCode).toBe(403);
      expect((await call(m, url, undefined)).statusCode).toBe(401);
    }
    expect((await call('POST', '/admin/reports/00000000-0000-4000-8000-000000000000/valid', h, {})).statusCode).toBe(403);
  });
  it('antrean pending (terlama dulu) + hitungan; valid → koreksi status ruangan, notifikasi ke pelapor, audit; tidak bisa ditinjau dua kali', async () => {
    const { user, h } = await newUser(); const r = await newRoom();
    const rep = (await send(h, { roomId: r.id, category: 'STATUS_MISMATCH', claimedStatus: 'OCCUPIED' })).json();
    const q = (await call('GET', `/admin/moderation?tab=pending&q=${rep.code}`, aa)).json();
    expect(q.data).toHaveLength(1);
    expect(q.data[0]).toMatchObject({ id: rep.id, author: { id: user.id }, status: 'PENDING' });
    expect(q.counts.pending).toBeGreaterThanOrEqual(1);
    expect((await call('GET', `/admin/reports/${rep.id}`, aa)).json().code).toBe(rep.code);

    const ok = await call('POST', `/admin/reports/${rep.id}/valid`, aa, { note: 'Sesuai CCTV' });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ statusApplied: true, report: { status: 'VALID', adminNote: 'Sesuai CCTV', reviewedBy: { id: adm.id } } });
    expect((await call('GET', `/rooms/${r.id}/status`, h)).json().status).toMatchObject({ status: 'OCCUPIED', source: 'ADMIN' });
    const notes = (await call('GET', '/notifications', h)).json();
    expect(notes.data[0]).toMatchObject({ type: 'REPORT_VALIDATED', readAt: null, data: { code: rep.code } });
    expect(notes.unreadCount).toBe(1);
    expect(await app.prisma.auditLog.count({ where: { action: 'report.validate', entityId: rep.id, actorId: adm.id } })).toBe(1);
    expect((await call('POST', `/admin/reports/${rep.id}/valid`, aa, {})).json().error.code).toBe('ALREADY_REVIEWED');
    expect((await call('POST', `/admin/reports/${rep.id}/invalid`, aa, { reason: 'terlambat' })).json().error.code).toBe('ALREADY_REVIEWED');
    const hist = (await call('GET', `/admin/moderation?tab=history&status=VALID&q=${rep.code}`, aa)).json();
    expect(hist.data.map((x: { id: string }) => x.id)).toEqual([rep.id]);
    expect((await call('GET', `/admin/moderation?tab=pending&q=${rep.code}`, aa)).json().data).toEqual([]);
  });
  it('tolak: alasan wajib; alasan dikirim ke pelapor; status ruangan tidak berubah', async () => {
    const { h } = await newUser(); const r = await newRoom();
    const rep = (await send(h, { roomId: r.id, category: 'STATUS_MISMATCH', claimedStatus: 'OCCUPIED' })).json();
    expect((await call('POST', `/admin/reports/${rep.id}/invalid`, aa, {})).statusCode).toBe(400);
    expect((await call('POST', `/admin/reports/${rep.id}/invalid`, aa, { reason: ' ' })).statusCode).toBe(400);
    const res = await call('POST', `/admin/reports/${rep.id}/invalid`, aa, { reason: 'Ruangan kosong saat dicek' });
    expect(res.json()).toMatchObject({ statusApplied: false, report: { status: 'INVALID', adminNote: 'Ruangan kosong saat dicek' } });
    expect((await call('GET', `/rooms/${r.id}/status`, h)).json().status).toMatchObject({ status: 'AVAILABLE', source: null });
    const mine = (await call('GET', `/reports/${rep.id}`, h)).json();
    expect(mine).toMatchObject({ status: 'INVALID', adminNote: 'Ruangan kosong saat dicek' });
    const nt = (await call('GET', '/notifications', h)).json().data[0];
    expect(nt).toMatchObject({ type: 'REPORT_REJECTED' });
    expect(nt.body).toContain('Ruangan kosong saat dicek');
  });
  it('dua admin meninjau bersamaan → tepat satu berhasil', async () => {
    const adm2 = await makeUser(app.prisma, 'rpb', { role: 'ADMIN' }); void adm2;
    const ab = (await login(app, emailOf('rpb', 'ADMIN'))).auth;
    const { h } = await newUser(); const r = await newRoom();
    const rep = (await send(h, { roomId: r.id, category: 'CLEANLINESS' })).json();
    const rs = await Promise.all([call('POST', `/admin/reports/${rep.id}/valid`, aa, {}), call('POST', `/admin/reports/${rep.id}/invalid`, ab, { reason: 'tidak benar' })]);
    expect(rs.map((x) => x.statusCode).sort()).toEqual([200, 409]);
  });
  it('anomali: daftar open, resolve (audit), ulang → 409', async () => {
    const { user } = await newUser(); const r = await newRoom();
    const res = await app.prisma.reservation.create({ data: { code: `T5-${TAG}-an`, roomId: r.id, userId: user.id, startsAt: new Date(Date.now() - 300 * 60_000), endsAt: new Date(Date.now() - 60 * 60_000), status: 'COMPLETED', checkedInAt: new Date(Date.now() - 299 * 60_000), checkedOutAt: new Date(Date.now() - 60 * 60_000) } });
    const flag = await app.prisma.anomalyFlag.create({ data: { roomId: r.id, reservationId: res.id, type: 'LONG_DURATION', detail: 'uji' } });
    const open = (await call('GET', '/admin/anomalies?status=open&pageSize=100', aa)).json();
    const found = open.data.find((x: { id: string }) => x.id === flag.id);
    expect(found).toMatchObject({ type: 'LONG_DURATION', room: { id: r.id }, reservation: { code: `T5-${TAG}-an`, user: { id: user.id } } });
    expect((await call('POST', `/admin/anomalies/${flag.id}/resolve`, aa)).json()).toEqual({ success: true });
    expect((await call('POST', `/admin/anomalies/${flag.id}/resolve`, aa)).json().error.code).toBe('ALREADY_RESOLVED');
    expect((await call('GET', '/admin/anomalies?status=open&pageSize=100', aa)).json().data.some((x: { id: string }) => x.id === flag.id)).toBe(false);
    expect((await call('GET', '/admin/anomalies?status=resolved&pageSize=100', aa)).json().data.some((x: { id: string }) => x.id === flag.id)).toBe(true);
    expect(await app.prisma.auditLog.count({ where: { action: 'anomaly.resolve', entityId: flag.id } })).toBe(1);
    await app.prisma.$transaction(async (tx) => { await tx.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER USER'); await tx.$executeRaw`DELETE FROM audit_logs WHERE entity_id = ${flag.id}`; await tx.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER USER'); });
  });
});
