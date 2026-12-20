import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Building, Room, User } from '@prisma/client';
import { config } from '../../src/config.js';
import { decryptSecret } from '../../src/lib/crypto.js';
import { googleProvider, mockProvider, providers, type ProviderEvent } from '../../src/modules/calendar/provider.js';
import { runDueSyncs, syncCalendar } from '../../src/modules/calendar/sync.js';
import { buildTestApp } from '../helpers/app.js';
import { emailOf, login, makeUser, purgeTestUsers } from '../helpers/users.js';
import { TAG, makeBuilding, makeRoom, purgeTestRooms } from '../helpers/rooms.js';

let app: FastifyInstance;
let student: User, adm: User;
let sh: Record<string, string>, ah: Record<string, string>;
let b: Building;
let n = 0;
const MIN = 60_000;
const at = (m: number) => new Date(Date.now() + m * MIN);
const wibToday = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const call = (m: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, h: Record<string, string> | undefined, payload?: object) => app.inject({ method: m, url: `/api/v1${url}`, headers: h, payload });
const newRoom = (): Promise<Room> => makeRoom(app.prisma, b.id, { number: `K${++n}` });
const orig = { ...providers };

/** provider tiruan yang dapat dikendalikan tes */
const ctl = { fail: false, events: (_roomId: string): ProviderEvent[] => [] };
const fake = { async fetchEvents({ rooms }: { rooms: { id: string }[] }) { if (ctl.fail) throw new Error('Layanan kalender tidak tersedia'); return new Map(rooms.map((r) => [r.id, ctl.events(r.id)])); } };
const ev = (id: string, s: number, e: number, title = 'Kuliah Uji'): ProviderEvent => ({ externalId: id, title, startsAt: at(s), endsAt: at(e) });
const createCal = async (roomIds: string[], name = `Kal ${TAG} ${++n}`) => (await call('POST', '/admin/calendars', ah, { provider: 'MOCK', externalId: `ext-${TAG}-${n}`, name, roomIds })).json();

/** nonaktifkan kalender non-uji (seed) selama blok, supaya runDueSyncs/state tidak menyentuh data seed */
async function isolateFromSeed<T>(fn: () => Promise<T>): Promise<T> {
  const others = await app.prisma.calendarConfig.findMany({ where: { name: { not: { contains: TAG } }, syncEnabled: true }, select: { id: true } });
  await app.prisma.calendarConfig.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { syncEnabled: false } });
  try { return await fn(); } finally { await app.prisma.calendarConfig.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { syncEnabled: true } }); }
}

beforeAll(async () => {
  app = await buildTestApp();
  student = await makeUser(app.prisma, 'cl1'); adm = await makeUser(app.prisma, 'cla', { role: 'ADMIN' });
  sh = (await login(app, emailOf('cl1'))).auth; ah = (await login(app, emailOf('cla', 'ADMIN'))).auth;
  b = await makeBuilding(app.prisma, 'cl');
  providers.MOCK = fake;
});
afterEach(() => { ctl.fail = false; ctl.events = () => []; vi.unstubAllGlobals(); config.GOOGLE_CLIENT_ID = undefined; config.GOOGLE_CLIENT_SECRET = undefined; });
afterAll(async () => { Object.assign(providers, orig); await purgeTestRooms(app.prisma, config.uploadDir); await purgeTestUsers(app.prisma); await app.close(); });

describe('admin kalender', () => {
  it('RBAC: 401 tanpa token, 403 mahasiswa', async () => {
    for (const [m, u] of [['GET', '/admin/calendars'], ['POST', '/admin/calendars'], ['POST', '/admin/calendars/00000000-0000-4000-8000-000000000000/sync']] as const) {
      expect((await call(m, u, undefined, { provider: 'MOCK', externalId: 'x', name: 'xx' })).statusCode).toBe(401);
      expect((await call(m, u, sh, { provider: 'MOCK', externalId: 'x', name: 'xx' })).statusCode).toBe(403);
    }
  });
  it('buat kalender GOOGLE: refresh token wajib, disimpan terenkripsi, tidak pernah dikembalikan; audit tanpa rahasia', async () => {
    expect((await call('POST', '/admin/calendars', ah, { provider: 'GOOGLE', externalId: 'a@group.calendar.google.com', name: `G ${TAG}` })).json().error.code).toBe('VALIDATION_ERROR');
    const token = 'rt-RAHASIA-1234567890';
    const r = await call('POST', '/admin/calendars', ah, { provider: 'GOOGLE', externalId: `g-${TAG}@group.calendar.google.com`, name: `G ${TAG} 2`, refreshToken: token, accountEmail: 'admin@telkomuniversity.ac.id' });
    expect(r.statusCode).toBe(201);
    expect(r.json().hasCredentials).toBe(true);
    expect(JSON.stringify(r.json())).not.toContain(token);
    const row = await app.prisma.calendarConfig.findUniqueOrThrow({ where: { id: r.json().id } });
    expect(row.credentialsEnc).toMatch(/^v1:/);
    expect(row.credentialsEnc).not.toContain(token);
    expect(JSON.parse(decryptSecret(row.credentialsEnc!))).toEqual({ refreshToken: token });
    const audit = await app.prisma.auditLog.findFirst({ where: { action: 'calendar.create', entityId: r.json().id } });
    expect(JSON.stringify(audit)).not.toContain(token);
    expect((await call('GET', `/admin/calendars/${r.json().id}`, ah)).json().lastError).toBeNull();
  });
  it('ruangan pemetaan tak ada → 400; ubah/lepas pemetaan menghapus event ruangan yang dilepas', async () => {
    const r1 = await newRoom(); const r2 = await newRoom();
    expect((await call('POST', '/admin/calendars', ah, { provider: 'MOCK', externalId: 'x', name: `Z ${TAG}`, roomIds: ['00000000-0000-4000-8000-000000000000'] })).json().error.code).toBe('ROOM_NOT_FOUND');
    ctl.events = () => [ev('e1', 10, 70)];
    const cal = await createCal([r1.id, r2.id]);
    expect(cal.rooms).toHaveLength(2);
    expect((await call('POST', `/admin/calendars/${cal.id}/sync`, ah)).json()).toMatchObject({ ok: true, events: 2 });
    const m = (await call('PUT', `/admin/calendars/${cal.id}/mappings`, ah, { roomIds: [r1.id] })).json();
    expect(m.rooms.map((x: { id: string }) => x.id)).toEqual([r1.id]);
    expect(m.eventCount).toBe(1);
    expect((await call('PUT', `/admin/calendars/${cal.id}`, ah, { syncIntervalMin: 5, name: `Ubah ${TAG}` })).json()).toMatchObject({ syncIntervalMin: 5 });
    expect((await call('PUT', `/admin/calendars/${cal.id}`, ah, {})).statusCode).toBe(400);
    expect((await call('PUT', `/admin/calendars/${cal.id}`, ah, { syncIntervalMin: 0 })).statusCode).toBe(400);
  });
  it('hapus kalender → event ikut hilang & status ruangan kembali', async () => {
    const r = await newRoom();
    ctl.events = () => [ev('now', -10, 50)];
    const cal = await createCal([r.id]);
    await call('POST', `/admin/calendars/${cal.id}/sync`, ah);
    expect((await call('GET', `/rooms/${r.id}/status`, sh)).json().status).toMatchObject({ status: 'RESERVED', source: 'CALENDAR' });
    expect((await call('DELETE', `/admin/calendars/${cal.id}`, ah)).json()).toEqual({ success: true });
    expect(await app.prisma.calendarEvent.count({ where: { roomId: r.id } })).toBe(0);
    expect((await call('GET', `/rooms/${r.id}/status`, sh)).json().status).toMatchObject({ status: 'AVAILABLE', source: null });
    expect((await call('GET', `/admin/calendars/${cal.id}`, ah)).statusCode).toBe(404);
  });
});

describe('sinkron & merge (FR-U06)', () => {
  it('sinkron mengisi event, memblokir booking (CALENDAR_CONFLICT) dan menjadi RESERVED; sinkron ulang menghapus event yang hilang', async () => {
    const r = await newRoom();
    ctl.events = () => [ev('k1', 120, 180), ev('k2', 300, 360)];
    const cal = await createCal([r.id]);
    const s = (await call('POST', `/admin/calendars/${cal.id}/sync`, ah)).json();
    expect(s).toMatchObject({ ok: true, events: 2, calendar: { syncStatus: 'OK', eventCount: 2, lastError: null } });
    const bk = await call('POST', '/reservations', sh, { roomId: r.id, startsAt: at(130).toISOString(), durationMinutes: 30 });
    expect(bk.json().error.code).toBe('CALENDAR_CONFLICT');
    ctl.events = () => [ev('k1', 120, 180)]; // k2 hilang di sumber
    expect((await call('POST', `/admin/calendars/${cal.id}/sync`, ah)).json().calendar.eventCount).toBe(1);
    expect((await call('POST', '/reservations', sh, { roomId: r.id, startsAt: at(310).toISOString(), durationMinutes: 30 })).statusCode).toBe(201);
  });
  it('/schedule menggabungkan reservasi (tanpa identitas) + event kalender, penanda "mine", state OK', async () => {
    const r = await newRoom();
    const day = new Date(Date.now() + 20 * MIN + 7 * 3_600_000).toISOString().slice(0, 10); // tanggal WIB saat acara mulai, bisa sudah besok
    ctl.events = () => [ev('s1', 20, 80, 'Struktur Data')];
    const cal = await createCal([r.id]);
    await call('POST', `/admin/calendars/${cal.id}/sync`, ah);
    await call('POST', '/reservations', sh, { roomId: r.id, startsAt: at(200).toISOString(), durationMinutes: 60 });
    const res = (await call('GET', `/schedule?date=${day}&roomId=${r.id}`, sh)).json();
    const sources = res.items.map((i: { source: string }) => i.source);
    expect(sources).toEqual(expect.arrayContaining(['CALENDAR']));
    const cal1 = res.items.find((i: { source: string }) => i.source === 'CALENDAR');
    expect(cal1).toMatchObject({ title: 'Struktur Data', mine: false });
    const mineItem = res.items.find((i: { source: string }) => i.source === 'RESERVATION');
    if (mineItem) expect(mineItem).toMatchObject({ mine: true, title: null }); // bila lewat tengah malam WIB item bisa jatuh di hari berikutnya
    expect(JSON.stringify(res)).not.toMatch(/userId|"name":"Tes/);
    const other = (await call('GET', `/schedule?date=${day}&roomId=${r.id}`, ah)).json();
    expect(other.items.every((i: { mine: boolean }) => !i.mine)).toBe(true);
    expect((await call('GET', '/schedule?date=besok', sh)).statusCode).toBe(400);
    expect((await call('GET', '/schedule?date=2026-13-40', sh)).statusCode).toBe(400);
    const month = (await call('GET', `/schedule/month?month=${day.slice(0, 7)}`, sh)).json();
    expect(month.days.length).toBeGreaterThanOrEqual(28);
    expect(month.days.reduce((s: number, d: { events: number }) => s + d.events, 0)).toBeGreaterThanOrEqual(1);
    expect((await call('GET', '/schedule/month?month=2026-99', sh)).statusCode).toBe(400);
    expect((await call('GET', `/schedule?date=${day}`, undefined)).statusCode).toBe(401);
  });
  it('sumber gagal → FAILED + pesan, event lama dipertahankan (fallback) & /schedule memberi peringatan STALE; pulih → OK', async () => {
    const r = await newRoom();
    const day = new Date(Date.now() + 30 * MIN + 7 * 3_600_000).toISOString().slice(0, 10); // tanggal WIB saat acara mulai, bisa sudah besok
    ctl.events = () => [ev('f1', 30, 90, 'Kuliah Lama')];
    const cal = await createCal([r.id]);
    await call('POST', `/admin/calendars/${cal.id}/sync`, ah);
    ctl.fail = true;
    const bad = (await call('POST', `/admin/calendars/${cal.id}/sync`, ah)).json();
    expect(bad).toMatchObject({ ok: false, error: 'Layanan kalender tidak tersedia', calendar: { syncStatus: 'FAILED', eventCount: 1 } });
    const sched = (await call('GET', `/schedule?date=${day}&roomId=${r.id}`, sh)).json();
    expect(sched.calendar.state).toBe('STALE');
    expect(sched.calendar.warning).toContain('gagal disinkronkan');
    expect(sched.items.some((i: { title: string }) => i.title === 'Kuliah Lama')).toBe(true); // data terakhir tetap tampil
    ctl.fail = false;
    expect((await call('POST', `/admin/calendars/${cal.id}/sync`, ah)).json()).toMatchObject({ ok: true, calendar: { syncStatus: 'OK', lastError: null } });
    expect((await call('GET', `/schedule?date=${day}&roomId=${r.id}`, sh)).json().calendar.state).toBe('OK');
  });
  it('tanpa kalender aktif → NOT_CONFIGURED tanpa peringatan', async () => {
    await isolateFromSeed(async () => {
      const mine = await app.prisma.calendarConfig.findMany({ where: { name: { contains: TAG } }, select: { id: true } });
      await app.prisma.calendarConfig.updateMany({ where: { id: { in: mine.map((m) => m.id) } }, data: { syncEnabled: false } });
      const res = (await call('GET', `/schedule?date=${wibToday()}`, sh)).json();
      expect(res.calendar).toEqual({ state: 'NOT_CONFIGURED', lastSyncAt: null, warning: null });
      await app.prisma.calendarConfig.updateMany({ where: { id: { in: mine.map((m) => m.id) } }, data: { syncEnabled: true } });
    });
  });
  it('syncCalendar: klaim BUSY, DISABLED, NOT_FOUND', async () => {
    const r = await newRoom();
    const cal = await createCal([r.id]);
    await app.prisma.calendarConfig.update({ where: { id: cal.id }, data: { syncStatus: 'SYNCING' } });
    expect(await syncCalendar(app.prisma, app.realtime, cal.id)).toMatchObject({ ok: false, skipped: 'BUSY' });
    await app.prisma.calendarConfig.update({ where: { id: cal.id }, data: { syncStatus: 'OK', syncEnabled: false } });
    expect(await syncCalendar(app.prisma, app.realtime, cal.id)).toMatchObject({ skipped: 'DISABLED' });
    expect(await syncCalendar(app.prisma, app.realtime, '00000000-0000-4000-8000-000000000000')).toMatchObject({ skipped: 'NOT_FOUND' });
  });
  it('runDueSyncs: hanya yang jatuh tempo (interval) yang disinkronkan', async () => {
    await isolateFromSeed(async () => {
      const r1 = await newRoom(); const r2 = await newRoom();
      ctl.events = () => [ev('d1', 10, 20)];
      const due = await createCal([r1.id]); const fresh = await createCal([r2.id]);
      await app.prisma.calendarConfig.update({ where: { id: fresh.id }, data: { lastSyncAt: new Date(), syncStatus: 'OK' } });
      const out = await runDueSyncs(app.prisma, app.realtime);
      const ids = out.map((o) => o.id); // kalender uji lain dari tes sebelumnya yang belum pernah sinkron juga ikut jatuh tempo
      expect(ids).toContain(due.id);
      expect(ids).not.toContain(fresh.id);
      expect(out.find((o) => o.id === due.id)!.ok).toBe(true);
      expect((await runDueSyncs(app.prisma, app.realtime)).map((o) => o.id)).not.toContain(due.id); // sudah baru disinkronkan
    });
  });
});

describe('adapter', () => {
  it('mock: deterministik, hanya hari kerja WIB, event valid', async () => {
    const rooms = [{ id: 'aaaaaaaa-0000-4000-8000-000000000001', number: '1' }, { id: 'bbbbbbbb-0000-4000-8000-000000000002', number: '2' }];
    const window = { from: new Date('2026-12-07T00:00:00Z'), to: new Date('2026-12-21T00:00:00Z') };
    const a = await mockProvider.fetchEvents({ calendar: { externalId: 'x', accountEmail: null, credentials: null }, window, rooms });
    const b2 = await mockProvider.fetchEvents({ calendar: { externalId: 'x', accountEmail: null, credentials: null }, window, rooms });
    expect(JSON.stringify([...a])).toBe(JSON.stringify([...b2]));
    for (const evs of a.values()) for (const e of evs) {
      const dow = new Date(e.startsAt.getTime() + 7 * 3_600_000).getUTCDay();
      expect(dow).toBeGreaterThanOrEqual(1); expect(dow).toBeLessThanOrEqual(5);
      expect(e.endsAt.getTime()).toBeGreaterThan(e.startsAt.getTime());
    }
    expect([...a.values()].flat().length).toBeGreaterThan(0);
  });
  it('google: butuh konfigurasi & token; membaca event (lewati sehari-penuh/dibatalkan), paginasi', async () => {
    const args = { calendar: { externalId: 'cal@x', accountEmail: null, credentials: { refreshToken: 'rt-1234567890' } }, window: { from: at(-60), to: at(600) }, rooms: [{ id: 'r1', number: '1' }] };
    await expect(googleProvider.fetchEvents(args)).rejects.toThrow(/belum dikonfigurasi/);
    config.GOOGLE_CLIENT_ID = 'cid'; config.GOOGLE_CLIENT_SECRET = 'sec';
    await expect(googleProvider.fetchEvents({ ...args, calendar: { ...args.calendar, credentials: null } })).rejects.toThrow(/belum diotorisasi/);
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: URL | string, init?: RequestInit) => {
      const url = String(u); calls.push(url);
      if (url.startsWith('https://oauth2.googleapis.com/token')) { expect(String(init?.body)).toContain('refresh_token=rt-1234567890'); return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3600 })); }
      expect((init?.headers as Record<string, string>).authorization).toBe('Bearer at-1');
      if (!url.includes('pageToken')) return new Response(JSON.stringify({ items: [{ id: 'a', summary: 'Kuliah', start: { dateTime: '2026-12-08T01:00:00Z' }, end: { dateTime: '2026-12-08T03:00:00Z' } }, { id: 'allday', start: { date: '2026-12-09' }, end: { date: '2026-12-10' } }], nextPageToken: 'p2' }));
      return new Response(JSON.stringify({ items: [{ id: 'c', status: 'cancelled', start: { dateTime: '2026-12-08T01:00:00Z' }, end: { dateTime: '2026-12-08T03:00:00Z' } }, { id: 'd', start: { dateTime: '2026-12-08T05:00:00Z' }, end: { dateTime: '2026-12-08T06:00:00Z' } }] }));
    }));
    const out = await googleProvider.fetchEvents(args);
    expect(out.get('r1')!.map((e) => e.externalId)).toEqual(['a', 'd']);
    expect(calls.filter((c) => c.includes('/calendars/cal%40x/events'))).toHaveLength(2);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 400 })));
    await expect(googleProvider.fetchEvents(args)).rejects.toThrow(/Otorisasi Google gagal/);
  });
});
