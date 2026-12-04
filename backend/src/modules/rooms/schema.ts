import { z } from 'zod';
import { PaginationQuery } from '../../lib/schemas.js';

export const IdParam = z.object({ id: z.uuid() });
export const RoomIdParam = z.object({ roomId: z.uuid() });

const iso = z.iso.datetime();
export const StatusEnum = z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED']);

export const BuildingDto = z.object({ id: z.uuid(), name: z.string(), code: z.string(), address: z.string().nullable() });
export const FacilityDto = z.object({ id: z.uuid(), name: z.string(), icon: z.string().nullable() });
export const RoomFacilityDto = FacilityDto.extend({ quantity: z.number().int() });
export const ImageDto = z.object({ id: z.uuid(), url: z.string().describe('path relatif, mis. /uploads/rooms/<id>/<file>.jpg — klien menambahkan base URL API'), sortOrder: z.number().int() });

/** A-8: status turunan + sumbernya */
export const StatusDto = z.object({
  status: StatusEnum,
  source: z.enum(['ADMIN', 'CHECKIN', 'MANUAL', 'RESERVATION', 'CALENDAR']).nullable().describe('null = default (tidak ada sumber aktif)'),
  since: iso.nullable(),
  until: iso.nullable().describe('kapan sumber ini berakhir (null = tidak terbatas)'),
});

/** Kartu ruangan (daftar/hasil cari/saved) */
export const RoomCardDto = z.object({
  id: z.uuid(),
  number: z.string(),
  name: z.string().nullable(),
  floor: z.number().int(),
  capacity: z.number().int(),
  building: BuildingDto.pick({ id: true, name: true, code: true }),
  facilities: z.array(RoomFacilityDto),
  thumbnail: z.string().nullable(),
  status: StatusDto,
  isSaved: z.boolean(),
});

export const BusySlotDto = z.object({ startsAt: iso, endsAt: iso, source: z.enum(['RESERVATION', 'CHECKIN', 'CALENDAR']) });
export const RoomDetailDto = RoomCardDto.omit({ thumbnail: true }).extend({
  description: z.string().nullable(),
  building: BuildingDto,
  images: z.array(ImageDto),
  schedule: z.array(BusySlotDto).describe('rentang sibuk 24 jam ke depan (tanpa identitas pemesan)'),
});

/** `facilities=id1&facilities=id2`, `facilities=id1,id2`, atau `facilities[]=id1&facilities[]=id2` — semua fasilitas harus ada (AND). */
const idList = z.union([z.string(), z.array(z.string())]).optional().transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean)));
export const RoomSearchQuery = PaginationQuery.extend({
  q: z.string().trim().max(100).optional().describe('cari nama / nomor / gedung (sebagian kata, tak peka huruf besar)'),
  building: z.string().trim().max(60).optional().describe('id gedung (uuid) atau kode gedung'),
  floor: z.coerce.number().int().min(-2).max(50).optional(),
  minCapacity: z.coerce.number().int().min(1).max(5000).optional(),
  facilities: idList.describe('id fasilitas; semua harus dimiliki (AND)'),
  'facilities[]': idList,
  onlyAvailable: z.enum(['true', 'false']).default('false').transform((v) => v === 'true').describe('true = hanya yang berstatus Tersedia saat ini; default tampilkan semua status (A-7)'),
  sort: z.enum(['building', 'capacity', 'floor']).default('building'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
export type RoomSearchQuery = z.infer<typeof RoomSearchQuery>;

// ── Admin ──
const FacilityInput = z.object({ facilityId: z.uuid(), quantity: z.number().int().min(1).max(500).default(1) });
const roomFields = {
  buildingId: z.uuid(),
  number: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(100).nullable().optional(),
  floor: z.number().int().min(-2).max(50),
  capacity: z.number().int().min(1).max(5000),
  description: z.string().trim().max(1000).nullable().optional(),
};
export const RoomCreateBody = z.object({ ...roomFields, isActive: z.boolean().default(true), facilities: z.array(FacilityInput).max(30).default([]) });
// Update: TANPA default (default pada .partial() akan menimpa isActive/fasilitas saat field tidak dikirim)
export const RoomUpdateBody = z.object({ ...roomFields, isActive: z.boolean(), facilities: z.array(FacilityInput).max(30) }).partial().refine((b) => Object.keys(b).length > 0, 'Minimal satu field diubah');

export const AdminRoomListQuery = PaginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  building: z.string().trim().max(60).optional(),
  status: z.enum(['active', 'inactive']).optional().describe('aktif/nonaktif (bukan status Tersedia/Terisi)'),
  sort: z.enum(['building', 'capacity', 'floor', 'createdAt']).default('building'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
export const AdminRoomDto = RoomDetailDto.omit({ isSaved: true, schedule: true }).extend({
  qrCode: z.string(),
  isActive: z.boolean(),
  createdAt: iso,
  updatedAt: iso,
});
export const AdminRoomCardDto = RoomCardDto.omit({ isSaved: true }).extend({ isActive: z.boolean(), qrCode: z.string() });
export const RoomDeleteResponse = z.object({ success: z.literal(true), cancelledReservations: z.number().int() });
export const ImageParam = z.object({ id: z.uuid(), imageId: z.uuid() });
export const ImageDeleteResponse = z.object({ success: z.literal(true) });

// ── Saved & riwayat ──
export const SavedListQuery = PaginationQuery;
export const SavedResponse = z.object({ saved: z.boolean() });
export const HistoryItemDto = z.object({ id: z.uuid(), query: z.string(), createdAt: iso });
export const HistoryListDto = z.object({ data: z.array(HistoryItemDto) });
export const HistoryClearResponse = z.object({ success: z.literal(true), deleted: z.number().int() });
export const HistoryIdParam = z.object({ id: z.uuid() });

export const BuildingListDto = z.object({ data: z.array(BuildingDto.extend({ roomCount: z.number().int() })) });
export const FacilityListDto = z.object({ data: z.array(FacilityDto) });
