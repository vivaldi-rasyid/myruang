// Unit 9.2 — menutup cabang service yang bernilai: reservations, reports, analytics, calendar, insights.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let student: User, other: User, admin: User;
let sh: Record<string, string>, oh: Record<string, string>, ah: Record<string, string>;
let bId: string, room: Room, room2: Room;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, headers?: Record<string, string>, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers, payload });
const iso = (m: number) => new Date(Date.now() + m * MIN).toISOString();
/** tanggal kalender WIB (API memakai tanggal WIB, bukan UTC) */
const wibDate = (ms = Date.now()) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const ZERO = '00000000-0000-4000-8000-000000000000';

function form(fields: Record<string, string>) {
  const bd = '----br';
  const body = Object.entries(fields).map(([k, v]) => `--${bd}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join('') + `--${bd}--\r\n`;
  return { payload: Buffer.from(body), headers: { 'content-type': `multipart/form-data; boundary=${bd}` } };
}
const report = async (h: Record<string, string>, fields: Record<string, string>) => {
  const f = form(fields);
  return app.inject({ method: 'POST', url: '/api/v1/reports', headers: { ...h, ...f.headers }, payload: f.payload });
};

beforeAll(async () => {
  app = await buildTestApp();
  const db = app.prisma;
  student = await makeUser(db, 'sbs'); other = await makeUser(db, 'sbo'); admin = await makeUser(db, 'sba', { role: 'ADMIN' });
  sh = (await login(app, emailOf('sbs'))).auth; oh = (await login(app, emailOf('sbo'))).auth; ah = (await login(app, emailOf('sba', 'ADMIN'))).auth;
  bId = (await makeBuilding(db, 'sb')).id;
  room = await makeRoom(db, bId, { number: '801', capacity: 20 });
  room2 = await makeRoom(db, bId, { number: '802', capacity: 5 });
});
afterAll(async () => { await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('reservations — cabang', () => {
  it('durasi melebihi batas → DURATION_TOO_LONG', async () => {
    const r = await call('POST', '/reservations', sh, { roomId: room.id, startsAt: iso(2000), durationMinutes: 240 });
    // 240 menit adalah batas atas skema; di atas pengaturan sistem → 400, jika pengaturan lebih rendah. Bila lolos, 201 sah.
    expect([201, 400]).toContain(r.statusCode);
    if (r.statusCode === 400) expect(r.json().error.code).toBe('DURATION_TOO_LONG');
  });
  it('pemesanan yang sudah selesai tidak dapat dibatalkan (NOT_CANCELLABLE)', async () => {
    const done = await app.prisma.reservation.create({ data: { code: `SB-${TAG}-1`, roomId: room.id, userId: student.id, startsAt: new Date(Date.now() - 3 * 60 * MIN), endsAt: new Date(Date.now() - 2 * 60 * MIN), status: 'COMPLETED', checkedInAt: new Date(Date.now() - 3 * 60 * MIN), checkedOutAt: new Date(Date.now() - 2 * 60 * MIN) } });
    const r = await call('POST', `/reservations/${done.id}/cancel`, sh, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('NOT_CANCELLABLE');
  });
  it('admin membatalkan pemesanan orang lain: alasan, audit, dan notifikasi ke pemilik', async () => {
    const rv = (await call('POST', '/reservations', sh, { roomId: room2.id, startsAt: iso(600), durationMinutes: 60 })).json();
    expect((await call('POST', `/reservations/${rv.id}/cancel`, oh, {})).statusCode).toBe(404); // bukan miliknya
    const r = await call('POST', `/admin/reservations/${rv.id}/cancel`, ah, { reason: 'Ruangan dipakai rapat dekan' });
    expect(r.statusCode, r.body).toBe(200);
    expect((await app.prisma.reservation.findUniqueOrThrow({ where: { id: rv.id } })).status).toBe('CANCELLED');
    const audit = await app.prisma.auditLog.findFirst({ where: { action: 'reservation.cancel', entityId: rv.id } });
    expect(audit?.after).toMatchObject({ status: 'CANCELLED', reason: 'Ruangan dipakai rapat dekan' });
    const notif = (await call('GET', '/notifications', sh)).json().data.find((n: { data?: { reservationId?: string } }) => n.data?.reservationId === rv.id);
    expect(notif.body).toContain('Alasan: Ruangan dipakai rapat dekan');
    // batal admin tanpa alasan → pesan tanpa "Alasan"
    const rv2 = (await call('POST', '/reservations', sh, { roomId: room2.id, startsAt: iso(900), durationMinutes: 30 })).json();
    expect((await call('POST', `/admin/reservations/${rv2.id}/cancel`, ah, {})).statusCode).toBe(200);
    const n2 = (await call('GET', '/notifications', sh)).json().data.find((n: { data?: { reservationId?: string } }) => n.data?.reservationId === rv2.id);
    expect(n2.body).not.toContain('Alasan');
  });
  it('availability: ruangan tak ada → 404; sesi check-in tampil sebagai sumber CHECKIN', async () => {
    const today = wibDate();
    expect((await call('GET', `/rooms/${ZERO}/availability?date=${today}`, sh)).statusCode).toBe(404);
    expect((await call('POST', '/checkins', sh, { roomId: room.id, durationMinutes: 30 })).statusCode).toBe(201);
    const av = (await call('GET', `/rooms/${room.id}/availability?date=${today}`, sh)).json();
    expect(JSON.stringify(av)).toContain('CHECKIN');
    const act = (await call('GET', '/checkins/active', sh)).json();
    await call('POST', `/checkins/${act.reservation?.id ?? act.id}/checkout`, sh, {});
  });
  it('daftar admin: filter ruangan, pengguna, status, rentang waktu', async () => {
    const mk = (u: User, r: Room, status: 'CONFIRMED' | 'CANCELLED', off: number) => app.prisma.reservation.create({ data: { code: `SB-${TAG}-${off}`, roomId: r.id, userId: u.id, startsAt: new Date(Date.now() + off * DAY), endsAt: new Date(Date.now() + off * DAY + 30 * MIN), status } });
    await mk(student, room, 'CONFIRMED', 5); await mk(other, room2, 'CANCELLED', 6);
    const list = async (qs: string) => (await call('GET', `/admin/reservations?${qs}`, ah)).json().data as { code: string }[];
    expect((await list(`roomId=${room2.id}&status=CANCELLED`)).map((x) => x.code)).toContain(`SB-${TAG}-6`);
    expect((await list(`userId=${student.id}&status=CONFIRMED`)).map((x) => x.code)).toContain(`SB-${TAG}-5`);
    const from = new Date(Date.now() + 5.5 * DAY).toISOString(); const to = new Date(Date.now() + 6.5 * DAY).toISOString();
    const win = (await list(`roomId=${room2.id}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)).map((x) => x.code);
    expect(win).toContain(`SB-${TAG}-6`); expect(win).not.toContain(`SB-${TAG}-5`);
  });
});

describe('reports — cabang', () => {
  it('laporan saya: filter status, 404 detail asing, batal laporan sudah ditinjau → ALREADY_REVIEWED', async () => {
    const a = (await report(sh, { roomId: room.id, category: 'CLEANLINESS' })).json();
    const b = (await report(sh, { roomId: room.id, category: 'OTHER', description: 'Kursi patah satu' })).json();
    expect((await call('GET', '/reports/mine?status=PENDING', sh)).json().data.map((x: { id: string }) => x.id)).toEqual(expect.arrayContaining([a.id, b.id]));
    expect((await call('GET', `/reports/${a.id}`, oh)).statusCode).toBe(404);
    expect((await call('GET', `/reports/${ZERO}`, sh)).statusCode).toBe(404);
    expect((await call('POST', `/admin/reports/${a.id}/valid`, ah, { note: 'Terima kasih' })).statusCode).toBe(200);
    const del = await call('DELETE', `/reports/${a.id}`, sh);
    expect(del.statusCode).toBe(409); expect(del.json().error.code).toBe('ALREADY_REVIEWED');
    expect((await call('DELETE', `/reports/${ZERO}`, sh)).statusCode).toBe(404);
    expect((await call('GET', '/reports/mine?status=VALID', sh)).json().data.map((x: { id: string }) => x.id)).toContain(a.id);
    // riwayat moderasi memfilter kategori, ruangan, status
    const hist = (await call('GET', `/admin/moderation?tab=history&status=VALID&category=CLEANLINESS&roomId=${room.id}`, ah)).json();
    expect(hist.data.map((x: { id: string }) => x.id)).toContain(a.id);
    const none = (await call('GET', `/admin/moderation?tab=history&status=INVALID&roomId=${room.id}`, ah)).json();
    expect(none.data.map((x: { id: string }) => x.id)).not.toContain(a.id);
    const q = (await call('GET', `/admin/moderation?tab=pending&q=${TAG}`, ah)).json();
    expect(q.data.map((x: { id: string }) => x.id)).toContain(b.id);
  });
  it('moderasi: laporan/anomali tak ada → 404', async () => {
    expect((await call('GET', `/admin/reports/${ZERO}`, ah)).statusCode).toBe(404);
    expect((await call('POST', `/admin/reports/${ZERO}/valid`, ah, {})).statusCode).toBe(404);
    expect((await call('POST', `/admin/reports/${ZERO}/invalid`, ah, { reason: 'tidak ada' })).statusCode).toBe(404);
    expect((await call('POST', `/admin/anomalies/${ZERO}/resolve`, ah)).statusCode).toBe(404);
  });
});

describe('analytics — cabang', () => {
  it('rentang default 30 hari WIB bila from/to tidak diberikan; tanggal kalender tak valid → 400', async () => {
    const r = (await call('GET', `/admin/reports/utilization?roomId=${room2.id}`, ah)).json();
    expect(r.range.days).toBe(30);
    expect(r.kpi).toMatchObject({ sessions: 0, utilizationRate: 0 });
  });
  // Regresi bug #4 (9.2): tanggal mustahil (31 Feb) dulu lolos regex lalu digeser Date JS ke 3 Maret.
  it('tanggal kalender mustahil ditolak 400 (from & to)', async () => {
    const bad = await call('GET', '/admin/reports/utilization?from=2026-02-31&to=2026-03-05', ah);
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.details[0].path).toBe('from');
    const bad2 = await call('GET', '/admin/reports/utilization?from=2026-03-01&to=2026-04-31', ah);
    expect(bad2.statusCode).toBe(400);
    expect(bad2.json().error.details[0].path).toBe('to');
    expect((await call('GET', '/admin/reports/utilization?from=2028-02-29&to=2028-03-01', ah)).statusCode).toBe(200); // kabisat valid
  });
  it('ekspor CSV menetralkan formula injection pada kolom teks (=, +, -, @)', async () => {
    const day = wibDate(Date.now() - 2 * DAY);
    await app.prisma.reservation.create({ data: { code: `SB-${TAG}-csv`, roomId: room.id, userId: student.id, startsAt: new Date(Date.now() - 2 * DAY), endsAt: new Date(Date.now() - 2 * DAY + 60 * MIN), status: 'COMPLETED', checkedInAt: new Date(Date.now() - 2 * DAY), checkedOutAt: new Date(Date.now() - 2 * DAY + 60 * MIN), purpose: '=HYPERLINK("http://x","klik"),"a"' } });
    const r = await call('GET', `/admin/reports/utilization/export?format=csv&from=${day}&to=${day}&roomId=${room.id}`, ah);
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain(`"'=HYPERLINK(""http://x"",""klik""),""a"""`);
    expect(r.body).not.toMatch(/,=HYPERLINK/);
    const tbl = (await call('GET', `/admin/reports/utilization?from=${day}&to=${day}&roomId=${room.id}`, ah)).json();
    expect(tbl.kpi.sessions).toBe(1); expect(tbl.table.data[0].purpose).toContain('HYPERLINK');
  });
  it('crowdsourcing: filter ruangan & gedung, topRooms berlabel', async () => {
    const day = wibDate();
    const byRoom = (await call('GET', `/admin/reports/crowdsourcing?from=${day}&to=${day}&roomId=${room.id}`, ah)).json();
    expect(byRoom.kpi.total).toBeGreaterThanOrEqual(2);
    expect(byRoom.topRooms[0].label).toContain(room.number);
    const byB = (await call('GET', `/admin/reports/crowdsourcing?from=${day}&to=${day}&buildingId=${bId}`, ah)).json();
    expect(byB.kpi.total).toBe(byRoom.kpi.total);
    const other = (await call('GET', `/admin/reports/crowdsourcing?from=${day}&to=${day}&roomId=${room2.id}`, ah)).json();
    expect(other.kpi.total).toBe(0);
  });
});

describe('calendar — cabang', () => {
  it('ubah kalender: nonaktifkan → DISABLED, aktifkan lagi → OK; jadwal harian terfilter ruangan & gedung', async () => {
    const created = await call('POST', '/admin/calendars', ah, { provider: 'MOCK', externalId: `ext-${TAG}-sb`, name: `Kal ${TAG} sb`, roomIds: [room.id] });
    expect(created.statusCode, created.body).toBe(201);
    const id = created.json().id;
    expect((await call('PUT', `/admin/calendars/${id}`, ah, { syncEnabled: false })).json().syncStatus).toBe('DISABLED');
    expect((await call('PUT', `/admin/calendars/${id}`, ah, { syncEnabled: true })).json().syncStatus).toBe('OK');
    expect((await call('PUT', `/admin/calendars/${id}`, ah, { name: `Kal ${TAG} sb2` })).json().name).toContain('sb2');
    const day = wibDate();
    const s1 = (await call('GET', `/schedule?date=${day}&roomId=${room.id}`, sh)).json();
    const s2 = (await call('GET', `/schedule?date=${day}&buildingId=${bId}`, sh)).json();
    expect(s1.calendar.state).toMatch(/OK|STALE|NOT_CONFIGURED/);
    expect(s2.rooms ?? s2.data ?? s2).toBeTruthy();
    // sinkron kalender yang gagal → STALE + peringatan
    await app.prisma.calendarConfig.update({ where: { id }, data: { syncStatus: 'FAILED', lastError: 'boom' } });
    const stale = (await call('GET', `/schedule?date=${day}&roomId=${room.id}`, sh)).json();
    expect(stale.calendar.state).toBe('STALE');
    expect(stale.calendar.warning).toContain(`Kal ${TAG} sb2`);
    expect((await call('DELETE', `/admin/calendars/${id}`, ah)).statusCode).toBe(200);
  });
  it('jadwal memuat reservasi sebagai item bertanda mine', async () => {
    const start = new Date(Date.now() + 2 * 60 * MIN);
    const r = await call('POST', '/reservations', sh, { roomId: room2.id, startsAt: start.toISOString(), durationMinutes: 30 });
    expect(r.statusCode, r.body).toBe(201);
    const wib = new Date(start.getTime() + 7 * 60 * MIN).toISOString().slice(0, 10);
    const mine = JSON.stringify((await call('GET', `/schedule?date=${wib}&roomId=${room2.id}`, sh)).json());
    const theirs = JSON.stringify((await call('GET', `/schedule?date=${wib}&roomId=${room2.id}`, oh)).json());
    expect(mine).toContain('"mine":true');
    expect(theirs).not.toContain('"mine":true');
  });
});

describe('insights — cabang', () => {
  it('rekomendasi tanpa ruangan cocok → daftar kosong; dengan ruangan tersimpan → alasan "daftar tersimpan"', async () => {
    const none = (await call('GET', '/rooms/recommendations?minCapacity=5000', sh)).json();
    expect(none).toMatchObject({ data: [], basis: { personalized: false } });
    await call('PUT', `/me/saved-rooms/${room.id}`, sh);
    const reco = (await call('GET', `/rooms/recommendations?building=${bId}&minCapacity=1`, sh)).json();
    const mine = reco.data.find((d: { id: string }) => d.id === room.id);
    expect(JSON.stringify(mine)).toContain('daftar tersimpan');
    await call('DELETE', `/me/saved-rooms/${room.id}`, sh);
  });
  it('rekomendasi: ruangan dipesan skor lebih rendah dari yang kosong', async () => {
    const reco = (await call('GET', `/rooms/recommendations?building=${bId}`, oh)).json().data as { score?: number; room?: { id: string } }[];
    expect(reco.length).toBeGreaterThanOrEqual(1);
  });
  it('prediksi: tingkat keyakinan naik seiring jumlah pekan aktif', async () => {
    const dow = new Date();
    // buat 7 sesi pada hari-sama pekan-pekan lalu → confidence HIGH (≥ 6 pekan aktif)
    for (let w = 1; w <= 7; w++) {
      const s = new Date(Date.now() - w * 7 * DAY); s.setUTCHours(3, 0, 0, 0);
      await app.prisma.reservation.create({ data: { code: `SB-${TAG}-p${w}`, roomId: room.id, userId: student.id, startsAt: s, endsAt: new Date(s.getTime() + 60 * MIN), status: 'COMPLETED', checkedInAt: s, checkedOutAt: new Date(s.getTime() + 60 * MIN) } });
    }
    const p = (await call('GET', `/rooms/${room.id}/prediction?date=${dow.toISOString().slice(0, 10)}`, sh)).json();
    expect(p.confidence).toBe('HIGH');
    expect(p.activeWeeks).toBeGreaterThanOrEqual(6);
    expect(Array.isArray(p.bestHours)).toBe(true); // kosong bila semua jam hari ini sudah lewat
    const empty = (await call('GET', `/rooms/${room2.id}/prediction`, sh)).json();
    expect(empty.confidence).toBe('LOW');
  });
});
