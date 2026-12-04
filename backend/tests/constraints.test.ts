import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';

// Tes integrasi constraint DB. Butuh Postgres jalan + migrasi + seed (npm run prisma:seed).
const db = new PrismaClient();
const T = Date.now().toString(36);
let buildingId: string, userId: string, roomId: string, adminId: string;
const at = (h: number, m = 0) => new Date(Date.UTC(2031, 0, 5, h, m));
const res = (code: string, s: Date, e: Date, status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED') =>
  db.reservation.create({ data: { code: `T-${T}-${code}`, roomId, userId, startsAt: s, endsAt: e, status } });

beforeAll(async () => {
  const b = await db.building.create({ data: { name: `TB-${T}`, code: `TB${T}` } });
  buildingId = b.id;
  const u = await db.user.create({ data: { name: 'Tes', email: `t-${T}@student.telkomuniversity.ac.id`, passwordHash: 'x' } });
  userId = u.id;
  adminId = (await db.user.create({ data: { name: 'Adm', email: `a-${T}@telkomuniversity.ac.id`, passwordHash: 'x', role: 'ADMIN' } })).id;
  roomId = (await db.room.create({ data: { buildingId, number: '1.01', floor: 1, capacity: 10, qrCode: `qr-${T}` } })).id;
});
afterAll(async () => {
  await db.reservation.deleteMany({ where: { roomId } });
  await db.report.deleteMany({ where: { roomId } });
  await db.room.deleteMany({ where: { buildingId } });
  await db.building.delete({ where: { id: buildingId } });
  await db.user.deleteMany({ where: { id: { in: [userId, adminId] } } });
  await db.$disconnect();
});

describe('reservations', () => {
  it('menolak reservasi aktif yang tumpang-tindih (exclusion)', async () => {
    await res('a', at(1), at(3));
    await expect(res('b', at(2), at(4))).rejects.toThrow(/reservations_no_overlap|exclusion/i);
  });
  it('mengizinkan reservasi bersebelahan (batas [) )', async () => {
    await expect(res('c', at(3), at(4))).resolves.toBeTruthy();
  });
  it('reservasi CANCELLED tidak memblokir slot', async () => {
    await expect(res('d', at(1), at(2), 'CANCELLED')).resolves.toBeTruthy();
  });
  it('menolak ends_at <= starts_at', async () => {
    await expect(res('e', at(8), at(7))).rejects.toThrow(/reservations_time_order/);
  });
  it('menolak durasi > 4 jam', async () => {
    await expect(res('f', at(10), at(15))).rejects.toThrow(/reservations_max_duration/);
  });
  it('menolak check-out sebelum check-in', async () => {
    await expect(db.reservation.create({ data: { code: `T-${T}-g`, roomId, userId, startsAt: at(16), endsAt: at(17), checkedOutAt: at(17) } })).rejects.toThrow(/reservations_checkout_after_checkin/);
  });
});

describe('rooms & users', () => {
  it('menolak kapasitas <= 0', async () => {
    await expect(db.room.create({ data: { buildingId, number: '9.9', floor: 1, capacity: 0, qrCode: `qr0-${T}` } })).rejects.toThrow(/rooms_capacity_positive/);
  });
  it('menolak nomor ruangan ganda dalam satu gedung', async () => {
    await expect(db.room.create({ data: { buildingId, number: '1.01', floor: 1, capacity: 5, qrCode: `qr2-${T}` } })).rejects.toThrow(/Unique constraint/);
  });
  it('menolak email huruf besar', async () => {
    await expect(db.user.create({ data: { name: 'X', email: `U-${T}@Student.ac.id`, passwordHash: 'x' } })).rejects.toThrow(/users_email_lowercase/);
  });
  it('menolak hapus gedung yang masih punya ruangan (FK Restrict)', async () => {
    await expect(db.building.delete({ where: { id: buildingId } })).rejects.toThrow();
  });
});

describe('reports & audit', () => {
  it('menolak laporan VALID tanpa waktu tinjau', async () => {
    await expect(db.report.create({ data: { code: `RT-${T}`, roomId, userId, category: 'OTHER', status: 'VALID', reviewedById: adminId } })).rejects.toThrow(/reports_review_consistency/);
  });
  it('audit_logs append-only: UPDATE & DELETE ditolak', async () => {
    const a = await db.auditLog.create({ data: { action: 'test', entityType: 'Test' } });
    await expect(db.auditLog.update({ where: { id: a.id }, data: { action: 'x' } })).rejects.toThrow(/append-only/);
    await expect(db.auditLog.delete({ where: { id: a.id } })).rejects.toThrow(/append-only/);
  });
});

describe('seed & view', () => {
  it('seed memuat data dan view room_usage_daily terbaca', async () => {
    expect(await db.room.count()).toBeGreaterThanOrEqual(20);
    const rows = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) n FROM room_usage_daily`;
    expect(Number(rows[0].n)).toBeGreaterThan(0);
  });
});
