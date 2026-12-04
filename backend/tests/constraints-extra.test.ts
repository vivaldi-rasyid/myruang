import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';

// Unit 9.1 — melengkapi constraints.test.ts: constraint/trigger/cascade DB yang belum punya tes.
// Butuh Postgres jalan + migrasi + seed.
const db = new PrismaClient();
const T = Date.now().toString(36);
let buildingId: string, userId: string, adminId: string, roomId: string, facilityId: string, calendarId: string;

beforeAll(async () => {
  buildingId = (await db.building.create({ data: { name: `XB-${T}`, code: `XB${T}` } })).id;
  userId = (await db.user.create({ data: { name: 'X', email: `x-${T}@student.telkomuniversity.ac.id`, passwordHash: 'x' } })).id;
  adminId = (await db.user.create({ data: { name: 'XA', email: `xa-${T}@telkomuniversity.ac.id`, passwordHash: 'x', role: 'ADMIN' } })).id;
  roomId = (await db.room.create({ data: { buildingId, number: '9.01', floor: 1, capacity: 10, qrCode: `qrx-${T}` } })).id;
  facilityId = (await db.facility.create({ data: { name: `Fas-${T}` } })).id;
  calendarId = (await db.calendarConfig.create({ data: { provider: 'MOCK', externalId: `cal-${T}`, name: `Kal ${T}` } })).id;
});
afterAll(async () => {
  await db.report.deleteMany({ where: { roomId } });
  await db.calendarConfig.deleteMany({ where: { id: calendarId } });
  await db.room.deleteMany({ where: { buildingId } });
  await db.facility.deleteMany({ where: { id: facilityId } });
  await db.building.deleteMany({ where: { id: buildingId } });
  await db.user.deleteMany({ where: { id: { in: [userId, adminId] } } });
  await db.$disconnect();
});

describe('CHECK constraint', () => {
  it.each([[-3], [51]])('rooms_floor_range menolak lantai %i', async (floor) => {
    await expect(db.room.create({ data: { buildingId, number: `F${floor}`, floor, capacity: 5, qrCode: `qrf${floor}-${T}` } })).rejects.toThrow(/rooms_floor_range/);
  });
  it.each([[-2], [50]])('rooms_floor_range menerima batas lantai %i', async (floor) => {
    const r = await db.room.create({ data: { buildingId, number: `G${floor}`, floor, capacity: 5, qrCode: `qrg${floor}-${T}` } });
    expect(r.floor).toBe(floor);
  });
  it.each([[0], [-1]])('room_facilities_qty_positive menolak jumlah %i', async (quantity) => {
    await expect(db.roomFacility.create({ data: { roomId, facilityId, quantity } })).rejects.toThrow(/room_facilities_qty_positive/);
  });
  it.each([[-1], [101]])('room_status_events_priority_range menolak prioritas %i', async (priority) => {
    await expect(db.roomStatusEvent.create({ data: { roomId, status: 'OCCUPIED', source: 'MANUAL', priority } })).rejects.toThrow(/room_status_events_priority_range/);
  });
  it('room_status_events menerima batas prioritas 0 dan 100', async () => {
    await db.roomStatusEvent.create({ data: { roomId, status: 'OCCUPIED', source: 'MANUAL', priority: 0 } });
    await db.roomStatusEvent.create({ data: { roomId, status: 'AVAILABLE', source: 'ADMIN', priority: 100 } });
  });
  it.each([[0], [1441]])('calendar_configs_interval menolak %i menit', async (syncIntervalMin) => {
    await expect(db.calendarConfig.create({ data: { provider: 'MOCK', externalId: `bad-${T}-${syncIntervalMin}`, name: 'x', syncIntervalMin } })).rejects.toThrow(/calendar_configs_interval/);
  });
  it('calendar_events_time_order menolak selesai ≤ mulai', async () => {
    const t = new Date(Date.UTC(2031, 0, 5, 3));
    await expect(db.calendarEvent.create({ data: { calendarId, roomId, externalId: `e-${T}`, title: 'x', startsAt: t, endsAt: t } })).rejects.toThrow(/calendar_events_time_order/);
  });
  it('reports_review_consistency: PENDING tidak boleh punya peninjau; non-PENDING wajib punya waktu tinjau', async () => {
    await expect(db.report.create({ data: { code: `RX-${T}`, roomId, userId, category: 'OTHER', status: 'PENDING', reviewedById: adminId } })).rejects.toThrow(/reports_review_consistency/);
    await expect(db.report.create({ data: { code: `RY-${T}`, roomId, userId, category: 'OTHER', status: 'INVALID' } })).rejects.toThrow(/reports_review_consistency/);
    // kombinasi sah
    await db.report.create({ data: { code: `RZ-${T}`, roomId, userId, category: 'OTHER', status: 'INVALID', reviewedById: adminId, reviewedAt: new Date() } });
    await db.report.create({ data: { code: `RW-${T}`, roomId, userId, category: 'OTHER', status: 'PENDING' } });
  });
});

describe('unik & FK', () => {
  it('saved_rooms: pasangan (user, ruangan) tidak boleh ganda', async () => {
    await db.savedRoom.create({ data: { userId, roomId } });
    await expect(db.savedRoom.create({ data: { userId, roomId } })).rejects.toThrow(/Unique constraint/);
  });
  it('device_tokens.token unik', async () => {
    await db.deviceToken.create({ data: { userId, token: `tok-${T}`, platform: 'ANDROID' } });
    await expect(db.deviceToken.create({ data: { userId: adminId, token: `tok-${T}`, platform: 'ANDROID' } })).rejects.toThrow(/Unique constraint/);
  });
  it('facilities: tidak boleh dihapus selagi dipakai ruangan (FK Restrict)', async () => {
    await db.roomFacility.create({ data: { roomId, facilityId, quantity: 2 } });
    await expect(db.facility.delete({ where: { id: facilityId } })).rejects.toThrow();
  });
  it('FK: reservasi tidak boleh menunjuk ruangan/pengguna yang tidak ada', async () => {
    const ghost = '00000000-0000-4000-8000-000000000000';
    await expect(db.reservation.create({ data: { code: `GX-${T}`, roomId: ghost, userId, startsAt: new Date(Date.UTC(2031, 5, 1, 1)), endsAt: new Date(Date.UTC(2031, 5, 1, 2)) } })).rejects.toThrow();
  });
});

describe('cascade', () => {
  it('menghapus pengguna menghapus saved_rooms & device_tokens miliknya', async () => {
    const u = await db.user.create({ data: { name: 'C', email: `c-${T}@student.telkomuniversity.ac.id`, passwordHash: 'x' } });
    await db.savedRoom.create({ data: { userId: u.id, roomId } });
    await db.deviceToken.create({ data: { userId: u.id, token: `ctok-${T}`, platform: 'IOS' } });
    await db.user.delete({ where: { id: u.id } });
    expect(await db.savedRoom.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.deviceToken.count({ where: { userId: u.id } })).toBe(0);
  });
  it('menghapus ruangan menghapus status events, fasilitas, event kalender, saved rooms', async () => {
    const r = await db.room.create({ data: { buildingId, number: `K${T}`.slice(0, 8), floor: 2, capacity: 8, qrCode: `qrk-${T}` } });
    await db.roomStatusEvent.create({ data: { roomId: r.id, status: 'RESERVED', source: 'CALENDAR', priority: 30 } });
    await db.roomFacility.create({ data: { roomId: r.id, facilityId } });
    await db.savedRoom.create({ data: { userId, roomId: r.id } });
    await db.calendarEvent.create({ data: { calendarId, roomId: r.id, externalId: `ek-${T}`, title: 'k', startsAt: new Date(Date.UTC(2031, 0, 6, 1)), endsAt: new Date(Date.UTC(2031, 0, 6, 2)) } });
    await db.room.delete({ where: { id: r.id } });
    expect(await db.roomStatusEvent.count({ where: { roomId: r.id } })).toBe(0);
    expect(await db.roomFacility.count({ where: { roomId: r.id } })).toBe(0);
    expect(await db.savedRoom.count({ where: { roomId: r.id } })).toBe(0);
    expect(await db.calendarEvent.count({ where: { roomId: r.id } })).toBe(0);
  });
});

describe('audit_logs append-only (lanjutan)', () => {
  it('TRUNCATE ditolak trigger (dibungkus transaksi yang selalu di-rollback agar aman)', async () => {
    const before = await db.auditLog.count();
    await expect(
      db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('TRUNCATE TABLE audit_logs');
        throw new Error('ROLLBACK-SENTINEL'); // bila trigger hilang, TRUNCATE tidak terjadi permanen
      }),
    ).rejects.toThrow(/append-only|tidak dapat/i);
    expect(await db.auditLog.count()).toBe(before);
  });
});
