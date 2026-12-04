// Bersihkan SEMUA data uji E2E (penanda "E2E-" pada nama gedung/ruangan/fasilitas/kalender, email "e2e-…").
// Jalankan: cd backend && npx tsx scripts/purge-e2e.ts   (juga dipanggil otomatis oleh teardown Playwright)
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const like = '%E2E-%';
const ulike = 'e2e-%';
await db.$transaction(async (tx) => {
  await tx.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER USER');
  const rooms = (await tx.$queryRaw<{ id: string }[]>`SELECT r.id::text FROM rooms r JOIN buildings b ON b.id = r.building_id WHERE b.name LIKE ${like} OR r.name LIKE ${like}`).map((r) => r.id);
  const users = (await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM users WHERE email LIKE ${ulike} OR name LIKE ${like}`).map((r) => r.id);
  const reps = rooms.length ? (await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM reports WHERE room_id::text = ANY(${rooms})`).map((r) => r.id) : [];
  const ents = [...rooms, ...users, ...reps];
  if (ents.length) await tx.$executeRaw`DELETE FROM audit_logs WHERE entity_id = ANY(${ents}) OR actor_id::text = ANY(${users})`;
  if (reps.length) await tx.$executeRaw`DELETE FROM notifications WHERE data->>'reportId' = ANY(${reps})`;
  if (users.length) await tx.$executeRaw`DELETE FROM notifications WHERE user_id::text = ANY(${users})`;
  if (rooms.length) {
    await tx.$executeRaw`DELETE FROM reservations WHERE room_id::text = ANY(${rooms})`;
    await tx.$executeRaw`DELETE FROM reports WHERE room_id::text = ANY(${rooms})`;
    await tx.$executeRaw`DELETE FROM rooms WHERE id::text = ANY(${rooms})`;
  }
  if (users.length) {
    await tx.$executeRaw`DELETE FROM reservations WHERE user_id::text = ANY(${users})`;
    await tx.$executeRaw`DELETE FROM users WHERE id::text = ANY(${users})`;
  }
  await tx.$executeRaw`DELETE FROM notifications WHERE body LIKE ${like} OR body ILIKE '%e2e-%'`;
  await tx.$executeRaw`DELETE FROM calendar_configs WHERE name LIKE ${like}`;
  await tx.$executeRaw`DELETE FROM buildings WHERE name LIKE ${like}`;
  await tx.$executeRaw`DELETE FROM facilities WHERE name LIKE ${like}`;
  await tx.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER USER');
  console.log(`purge-e2e: ${rooms.length} ruangan, ${users.length} pengguna, ${reps.length} laporan dihapus`);
});
await db.$disconnect();
