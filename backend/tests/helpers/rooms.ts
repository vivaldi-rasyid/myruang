import { rm } from 'node:fs/promises';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { removeUploaded } from '../../src/lib/uploads.js';
import { RUN } from './users.js';

/** Data uji ruangan: semua nama/kode memuat RUN agar bisa dibersihkan & difilter (q=RUN). */
export const TAG = `t5b${RUN}`;

export async function makeBuilding(db: PrismaClient, tag: string) {
  return db.building.create({ data: { name: `Gedung ${TAG} ${tag}`, code: `${TAG}-${tag}`.toUpperCase().slice(0, 30) } });
}
export async function makeFacility(db: PrismaClient, tag: string) {
  return db.facility.create({ data: { name: `Fas ${TAG} ${tag}` } });
}
export async function makeRoom(db: PrismaClient, buildingId: string, o: { number: string; floor?: number; capacity?: number; isActive?: boolean; facilityIds?: string[]; name?: string }) {
  return db.room.create({
    data: {
      buildingId, number: o.number, name: o.name ?? `Ruang ${TAG} ${o.number}`, floor: o.floor ?? 1, capacity: o.capacity ?? 20, isActive: o.isActive ?? true,
      qrCode: `MRQ-${TAG}-${buildingId.slice(0, 4)}-${o.number}`,
      facilities: { create: (o.facilityIds ?? []).map((facilityId) => ({ facilityId })) },
    },
  });
}

/** Bersihkan data uji ruangan (audit append-only → trigger dimatikan sementara dalam satu transaksi). Panggil SEBELUM purgeTestUsers. */
export async function purgeTestRooms(db: PrismaClient, uploadDir: string) {
  const like = `%${TAG}%`;
  const ids = (await db.$queryRaw<{ id: string }[]>`SELECT r.id::text FROM rooms r JOIN buildings b ON b.id = r.building_id WHERE b.name LIKE ${like} OR r.name LIKE ${like}`).map((r) => r.id);
  const reps = ids.length ? await db.$queryRaw<{ id: string; photo_url: string | null }[]>`SELECT id::text, photo_url FROM reports WHERE room_id::text = ANY(${ids})` : [];
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER USER');
    if (ids.length) {
      await tx.$executeRaw`DELETE FROM audit_logs WHERE entity_id = ANY(${ids})`;
      await tx.$executeRaw`DELETE FROM reservations WHERE room_id::text = ANY(${ids})`;
      const repIds = reps.map((r) => r.id);
      if (repIds.length) {
        await tx.$executeRaw`DELETE FROM notifications WHERE data->>'reportId' = ANY(${repIds})`;
        await tx.$executeRaw`DELETE FROM audit_logs WHERE entity_id = ANY(${repIds})`;
      }
      await tx.$executeRaw`DELETE FROM reports WHERE room_id::text = ANY(${ids})`;
      await tx.$executeRaw`DELETE FROM rooms WHERE id::text = ANY(${ids})`;
    }
    // notifikasi ke SEMUA admin (termasuk seed) yang menyebut label ruangan uji (kode gedung huruf besar → ILIKE)
    await tx.$executeRaw`DELETE FROM notifications WHERE body ILIKE ${like}`;
    await tx.$executeRaw`DELETE FROM calendar_configs WHERE name LIKE ${like}`;
    await tx.$executeRaw`DELETE FROM buildings WHERE name LIKE ${like}`;
    await tx.$executeRaw`DELETE FROM facilities WHERE name LIKE ${like}`;
    await tx.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER USER');
  });
  for (const r of reps) await removeUploaded(r.photo_url);
  for (const id of ids) await rm(path.join(uploadDir, 'rooms', id), { recursive: true, force: true });
}

/** Badan multipart/form-data minimal untuk app.inject(). */
export function multipartBody(filename: string, contentType: string, data: Buffer, field = 'file') {
  const boundary = `----t5b${RUN}`;
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { payload: Buffer.concat([head, data, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}
/** PNG 1×1 valid */
export const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
