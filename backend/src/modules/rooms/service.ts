import type { Prisma, PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { notFound } from '../../lib/errors.js';
import { busySlots, deriveStatuses, type DerivedStatus } from '../../lib/room-status.js';
import { pageMeta, skipTake, type PaginationQuery } from '../../lib/schemas.js';
import type { RoomSearchQuery } from './schema.js';
import { appNow } from '../../lib/clock.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HISTORY_MAX = 20;

export const roomInclude = {
  building: { select: { id: true, name: true, code: true, address: true } },
  facilities: { include: { facility: true }, orderBy: { facility: { name: 'asc' } } },
  images: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.RoomInclude;
export type RoomRow = Prisma.RoomGetPayload<{ include: typeof roomInclude }>;

export const iso = (d: Date | null) => (d ? d.toISOString() : null);
export const statusDto = (s: DerivedStatus) => ({ status: s.status, source: s.source, since: iso(s.since), until: iso(s.until) });
export const facilitiesDto = (r: RoomRow) => r.facilities.map((rf) => ({ id: rf.facility.id, name: rf.facility.name, icon: rf.facility.icon, quantity: rf.quantity }));
export const imagesDto = (r: RoomRow) => r.images.map((i) => ({ id: i.id, url: i.url, sortOrder: i.sortOrder }));

export function cardDto(r: RoomRow, status: DerivedStatus, isSaved: boolean) {
  return {
    id: r.id, number: r.number, name: r.name, floor: r.floor, capacity: r.capacity,
    building: { id: r.building.id, name: r.building.name, code: r.building.code },
    facilities: facilitiesDto(r), thumbnail: r.images[0]?.url ?? null, status: statusDto(status), isSaved,
  };
}

/** Filter gedung: uuid → id, selain itu → kode (tak peka huruf besar). Parameterized oleh Prisma. */
export const buildingWhere = (b: string): Prisma.RoomWhereInput => (UUID.test(b) ? { buildingId: b } : { building: { code: { equals: b, mode: 'insensitive' } } });

/** Tiap kata harus cocok dengan salah satu: nama, nomor, nama/kode gedung (mis. "TULT 301"). */
export function textWhere(q: string): Prisma.RoomWhereInput[] {
  return q.split(/\s+/).filter(Boolean).slice(0, 6).map((t) => ({
    OR: [
      { name: { contains: t, mode: 'insensitive' } },
      { number: { contains: t, mode: 'insensitive' } },
      { building: { name: { contains: t, mode: 'insensitive' } } },
      { building: { code: { contains: t, mode: 'insensitive' } } },
    ],
  }));
}

export const roomOrder = (sort: 'building' | 'capacity' | 'floor' | 'createdAt', order: 'asc' | 'desc'): Prisma.RoomOrderByWithRelationInput[] => {
  const tail: Prisma.RoomOrderByWithRelationInput[] = [{ floor: 'asc' }, { number: 'asc' }, { id: 'asc' }];
  if (sort === 'capacity') return [{ capacity: order }, ...tail];
  if (sort === 'floor') return [{ floor: order }, { number: 'asc' }, { id: 'asc' }];
  if (sort === 'createdAt') return [{ createdAt: order }, { id: 'asc' }];
  return [{ building: { name: order } }, ...tail];
};

const activeRoom: Prisma.RoomWhereInput = { deletedAt: null, isActive: true };

/** FR-U01 + fitur pendukung mahasiswa (saved, riwayat cari). */
export class RoomService {
  constructor(private readonly prisma: PrismaClient) {}

  private async savedSet(userId: string, roomIds: string[]) {
    if (!roomIds.length) return new Set<string>();
    const rows = await this.prisma.savedRoom.findMany({ where: { userId, roomId: { in: roomIds } }, select: { roomId: true } });
    return new Set(rows.map((r) => r.roomId));
  }

  async search(q: z.infer<typeof RoomSearchQuery>, userId: string) {
    const facilityIds = [...new Set([...q.facilities, ...q['facilities[]']])];
    if (facilityIds.some((f) => !UUID.test(f))) {
      // id fasilitas tidak valid tidak mungkin cocok → hasil kosong (bukan error SQL)
      return { data: [], meta: pageMeta(q, 0) };
    }
    const where: Prisma.RoomWhereInput = {
      ...activeRoom,
      AND: [
        ...(q.q ? textWhere(q.q) : []),
        ...facilityIds.map((id) => ({ facilities: { some: { facilityId: id } } })),
      ],
      ...(q.building && buildingWhere(q.building)),
      ...(q.floor !== undefined && { floor: q.floor }),
      ...(q.minCapacity !== undefined && { capacity: { gte: q.minCapacity } }),
    };
    // Status turunan tidak ada di DB → ambil kandidat (skala kampus: ratusan), hitung batch, filter & paginasi di memori.
    const rooms = await this.prisma.room.findMany({ where, include: roomInclude, orderBy: roomOrder(q.sort, q.order) });
    const statuses = await deriveStatuses(this.prisma, rooms.map((r) => r.id));
    const matched = q.onlyAvailable ? rooms.filter((r) => statuses.get(r.id)!.status === 'AVAILABLE') : rooms;
    const pageRows = matched.slice(skipTake(q).skip, skipTake(q).skip + q.pageSize);
    const saved = await this.savedSet(userId, pageRows.map((r) => r.id));
    if (q.q && q.page === 1) await this.recordSearch(userId, q.q).catch(() => undefined); // riwayat tidak boleh menggagalkan pencarian
    return { data: pageRows.map((r) => cardDto(r, statuses.get(r.id)!, saved.has(r.id))), meta: pageMeta(q, matched.length) };
  }

  async getOne(id: string, userId: string) {
    const room = await this.prisma.room.findFirst({ where: { id, ...activeRoom }, include: roomInclude });
    if (!room) throw notFound('Ruangan');
    const now = appNow();
    const [statuses, schedule, saved] = await Promise.all([deriveStatuses(this.prisma, [id], now), busySlots(this.prisma, id, now), this.savedSet(userId, [id])]);
    const c = cardDto(room, statuses.get(id)!, saved.has(id));
    const { thumbnail: _t, ...rest } = c;
    return {
      ...rest, description: room.description, building: room.building, images: imagesDto(room),
      schedule: schedule.map((s) => ({ startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), source: s.source })),
    };
  }

  async buildings() {
    const rows = await this.prisma.building.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { rooms: { where: activeRoom } } } } });
    return { data: rows.map(({ _count, ...b }) => ({ ...b, roomCount: _count.rooms })) };
  }

  async facilities() {
    return { data: await this.prisma.facility.findMany({ orderBy: { name: 'asc' } }) };
  }

  // ── Saved rooms ──
  async listSaved(userId: string, q: PaginationQuery) {
    const where: Prisma.SavedRoomWhereInput = { userId, room: activeRoom };
    const [rows, total] = await Promise.all([
      this.prisma.savedRoom.findMany({ where, orderBy: [{ createdAt: 'desc' }, { roomId: 'asc' }], ...skipTake(q), include: { room: { include: roomInclude } } }),
      this.prisma.savedRoom.count({ where }),
    ]);
    const statuses = await deriveStatuses(this.prisma, rows.map((r) => r.roomId));
    return { data: rows.map((r) => cardDto(r.room, statuses.get(r.roomId)!, true)), meta: pageMeta(q, total) };
  }

  /** Idempoten: menyimpan ruangan yang sudah tersimpan tetap sukses. */
  async save(userId: string, roomId: string) {
    const room = await this.prisma.room.findFirst({ where: { id: roomId, ...activeRoom }, select: { id: true } });
    if (!room) throw notFound('Ruangan');
    await this.prisma.savedRoom.upsert({ where: { userId_roomId: { userId, roomId } }, update: {}, create: { userId, roomId } });
    return { saved: true };
  }

  async unsave(userId: string, roomId: string) {
    await this.prisma.savedRoom.deleteMany({ where: { userId, roomId } });
    return { saved: false };
  }

  // ── Riwayat pencarian ──
  /** Kueri sama (tak peka huruf) dipindah ke paling baru; maksimal HISTORY_MAX per pengguna. */
  async recordSearch(userId: string, raw: string) {
    const query = raw.trim().replace(/\s+/g, ' ');
    if (query.length < 2) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.searchHistory.deleteMany({ where: { userId, query: { equals: query, mode: 'insensitive' } } });
      await tx.searchHistory.create({ data: { userId, query } });
      const old = await tx.searchHistory.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, skip: HISTORY_MAX, select: { id: true } });
      if (old.length) await tx.searchHistory.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    });
  }

  async history(userId: string) {
    const rows = await this.prisma.searchHistory.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: HISTORY_MAX });
    return { data: rows.map((r) => ({ id: r.id, query: r.query, createdAt: r.createdAt.toISOString() })) };
  }

  async clearHistory(userId: string) {
    const r = await this.prisma.searchHistory.deleteMany({ where: { userId } });
    return { success: true as const, deleted: r.count };
  }

  async deleteHistoryItem(userId: string, id: string) {
    const r = await this.prisma.searchHistory.deleteMany({ where: { id, userId }, });
    if (r.count === 0) throw notFound('Riwayat pencarian');
    return { success: true as const, deleted: r.count };
  }
}
