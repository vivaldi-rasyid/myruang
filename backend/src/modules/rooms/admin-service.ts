import { randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { removeUploaded, saveImage, sniffImage } from '../../lib/uploads.js';
import { writeAudit } from '../../lib/audit.js';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import { deriveStatuses } from '../../lib/room-status.js';
import { pageMeta, skipTake } from '../../lib/schemas.js';
import { buildingWhere, facilitiesDto, imagesDto, roomInclude, roomOrder, statusDto, textWhere, type RoomRow } from './service.js';
import type { AdminRoomListQuery, RoomCreateBody, RoomUpdateBody } from './schema.js';
import type { Actor } from '../users/service.js';
import { appNow } from '../../lib/clock.js';

export const MAX_IMAGES = 10;
/** Token yang dienkode di QR ruangan (HW-1): acak, tidak bisa ditebak dari nomor ruangan. */
export const newQrCode = () => `MRQ-${randomBytes(12).toString('base64url')}`;

// Snapshot audit
const snap = (r: RoomRow) => ({
  buildingId: r.buildingId, number: r.number, name: r.name, floor: r.floor, capacity: r.capacity, description: r.description, isActive: r.isActive, deleted: !!r.deletedAt,
  facilities: r.facilities.map((f) => ({ facilityId: f.facilityId, quantity: f.quantity })),
});

const adminDto = (r: RoomRow, s: ReturnType<typeof statusDto>) => ({
  id: r.id, number: r.number, name: r.name, floor: r.floor, capacity: r.capacity, description: r.description, qrCode: r.qrCode, isActive: r.isActive,
  building: r.building, facilities: facilitiesDto(r), images: imagesDto(r), thumbnail: r.images[0]?.url ?? null, status: s,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
});

/** FR-A01 — kelola ruangan (hanya ADMIN). */
export class RoomAdminService {
  constructor(private readonly prisma: PrismaClient) {}

  private async load(id: string, db: Prisma.TransactionClient | PrismaClient = this.prisma) {
    const r = await db.room.findFirst({ where: { id, deletedAt: null }, include: roomInclude });
    if (!r) throw notFound('Ruangan');
    return r;
  }

  private async assertRefs(db: Prisma.TransactionClient | PrismaClient, buildingId: string | undefined, facilities: { facilityId: string }[] | undefined) {
    if (buildingId && !(await db.building.findUnique({ where: { id: buildingId }, select: { id: true } }))) {
      throw new AppError(400, 'BUILDING_NOT_FOUND', 'Gedung tidak ditemukan.', [{ path: 'buildingId', message: 'Gedung tidak ada' }]);
    }
    if (facilities?.length) {
      const ids = [...new Set(facilities.map((f) => f.facilityId))];
      if (ids.length !== facilities.length) throw new AppError(400, 'DUPLICATE_FACILITY', 'Fasilitas tidak boleh dobel.', [{ path: 'facilities', message: 'Fasilitas dobel' }]);
      const found = await db.facility.count({ where: { id: { in: ids } } });
      if (found !== ids.length) throw new AppError(400, 'FACILITY_NOT_FOUND', 'Ada fasilitas yang tidak ditemukan.', [{ path: 'facilities', message: 'Fasilitas tidak ada' }]);
    }
  }

  /** (gedung, nomor) unik — termasuk ruangan terhapus (soft delete menahan nomor, lihat erd.md). */
  private async assertNumberFree(db: Prisma.TransactionClient | PrismaClient, buildingId: string, number: string, exceptId?: string) {
    const dup = await db.room.findFirst({ where: { buildingId, number, ...(exceptId && { id: { not: exceptId } }) }, select: { deletedAt: true } });
    if (dup) throw conflict('ROOM_NUMBER_TAKEN', dup.deletedAt ? 'Nomor ruangan ini dipakai ruangan yang sudah dihapus di gedung tersebut.' : 'Nomor ruangan sudah dipakai di gedung ini.', [{ path: 'number', message: 'Nomor sudah dipakai' }]);
  }

  async list(q: z.infer<typeof AdminRoomListQuery>) {
    const where: Prisma.RoomWhereInput = {
      deletedAt: null,
      ...(q.status && { isActive: q.status === 'active' }),
      ...(q.building && buildingWhere(q.building)),
      ...(q.q && { AND: textWhere(q.q) }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.room.findMany({ where, include: roomInclude, orderBy: roomOrder(q.sort, q.order), ...skipTake(q) }),
      this.prisma.room.count({ where }),
    ]);
    const st = await deriveStatuses(this.prisma, rows.map((r) => r.id));
    return { data: rows.map((r) => adminDto(r, statusDto(st.get(r.id)!))), meta: pageMeta(q, total) };
  }

  async getOne(id: string) {
    const r = await this.load(id);
    return adminDto(r, statusDto((await deriveStatuses(this.prisma, [id])).get(id)!));
  }

  async create(body: z.infer<typeof RoomCreateBody>, actor: Actor) {
    const id = await this.prisma.$transaction(async (tx) => {
      await this.assertRefs(tx, body.buildingId, body.facilities);
      await this.assertNumberFree(tx, body.buildingId, body.number);
      const room = await tx.room.create({
        data: {
          buildingId: body.buildingId, number: body.number, name: body.name ?? null, floor: body.floor, capacity: body.capacity,
          description: body.description ?? null, isActive: body.isActive, qrCode: newQrCode(),
          facilities: { create: body.facilities.map((f) => ({ facilityId: f.facilityId, quantity: f.quantity })) },
        },
        include: roomInclude,
      });
      await writeAudit(tx, { actorId: actor.id, action: 'room.create', entityType: 'Room', entityId: room.id, after: snap(room), ip: actor.ip });
      return room.id;
    });
    return this.getOne(id);
  }

  async update(id: string, body: z.infer<typeof RoomUpdateBody>, actor: Actor) {
    await this.prisma.$transaction(async (tx) => {
      const before = await this.load(id, tx);
      await this.assertRefs(tx, body.buildingId, body.facilities);
      const buildingId = body.buildingId ?? before.buildingId;
      const number = body.number ?? before.number;
      if (buildingId !== before.buildingId || number !== before.number) await this.assertNumberFree(tx, buildingId, number, id);
      const { facilities, ...fields } = body;
      await tx.room.update({ where: { id }, data: fields });
      if (facilities) {
        await tx.roomFacility.deleteMany({ where: { roomId: id } });
        await tx.roomFacility.createMany({ data: facilities.map((f) => ({ roomId: id, facilityId: f.facilityId, quantity: f.quantity })) });
      }
      const after = await this.load(id, tx);
      await writeAudit(tx, { actorId: actor.id, action: 'room.update', entityType: 'Room', entityId: id, before: snap(before), after: snap(after), ip: actor.ip });
    });
    return this.getOne(id);
  }

  /** Soft delete (A-4/FR-A01): ruangan hilang dari aplikasi, riwayat tetap; booking mendatang dibatalkan. Konfirmasi hapus = tugas klien. */
  async remove(id: string, actor: Actor) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.load(id, tx);
      const now = appNow();
      const cancelled = await tx.reservation.updateMany({ where: { roomId: id, status: 'CONFIRMED', startsAt: { gt: now } }, data: { status: 'CANCELLED', cancelledAt: now, cancelledById: actor.id } });
      await tx.room.update({ where: { id }, data: { deletedAt: now, isActive: false } });
      await writeAudit(tx, { actorId: actor.id, action: 'room.delete', entityType: 'Room', entityId: id, before: snap(before), after: { deleted: true, cancelledReservations: cancelled.count }, ip: actor.ip });
      return { success: true as const, cancelledReservations: cancelled.count };
    });
  }

  // ── Foto ──
  /** Validasi isi file (magic bytes), bukan hanya ekstensi/Content-Type dari klien. */

  async addImage(roomId: string, buf: Buffer, actor: Actor) {
    const ext = sniffImage(buf);
    if (!ext) throw new AppError(400, 'INVALID_IMAGE', 'File harus berupa gambar JPG, PNG, atau WebP yang valid.');
    await this.load(roomId);
    const count = await this.prisma.roomImage.count({ where: { roomId } });
    if (count >= MAX_IMAGES) throw conflict('IMAGE_LIMIT', `Maksimal ${MAX_IMAGES} foto per ruangan.`);
    const url = await saveImage(`rooms/${roomId}`, buf, ext);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const last = await tx.roomImage.aggregate({ where: { roomId }, _max: { sortOrder: true } });
        const img = await tx.roomImage.create({ data: { roomId, url, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
        await writeAudit(tx, { actorId: actor.id, action: 'room.image_add', entityType: 'Room', entityId: roomId, after: { imageId: img.id, url: img.url }, ip: actor.ip });
        return { id: img.id, url: img.url, sortOrder: img.sortOrder };
      });
    } catch (e) {
      await removeUploaded(url);
      throw e;
    }
  }

  async removeImage(roomId: string, imageId: string, actor: Actor) {
    await this.load(roomId);
    const img = await this.prisma.roomImage.findFirst({ where: { id: imageId, roomId } });
    if (!img) throw notFound('Foto');
    await this.prisma.$transaction(async (tx) => {
      await tx.roomImage.delete({ where: { id: imageId } });
      await writeAudit(tx, { actorId: actor.id, action: 'room.image_remove', entityType: 'Room', entityId: roomId, before: { imageId, url: img.url }, ip: actor.ip });
    });
    await removeUploaded(img.url);
    return { success: true as const };
  }
}
