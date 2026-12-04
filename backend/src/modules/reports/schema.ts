import { z } from 'zod';
import { PaginationQuery } from '../../lib/schemas.js';
import { IdParam, StatusEnum } from '../rooms/schema.js';

export { IdParam };
const iso = z.iso.datetime();
export const CategoryEnum = z.enum(['STATUS_MISMATCH', 'FACILITY_DAMAGE', 'CLEANLINESS', 'OTHER']);
export const ReportStatusEnum = z.enum(['PENDING', 'VALID', 'INVALID']);

const RoomRef = z.object({ id: z.uuid(), number: z.string(), name: z.string().nullable(), floor: z.number().int(), building: z.object({ id: z.uuid(), name: z.string(), code: z.string() }) });
export const ReportDto = z.object({
  id: z.uuid(), code: z.string().describe('mis. RP-1042'),
  category: CategoryEnum, description: z.string().nullable(), photoUrl: z.string().nullable().describe('path relatif /uploads/reports/…'),
  claimedStatus: StatusEnum.nullable().describe('STATUS_MISMATCH: status yang menurut pelapor benar'),
  status: ReportStatusEnum, adminNote: z.string().nullable().describe('alasan penolakan / catatan admin (terlihat oleh pelapor)'),
  room: RoomRef, createdAt: iso, reviewedAt: iso.nullable(),
});
export const AdminReportDto = ReportDto.extend({
  author: z.object({ id: z.uuid(), name: z.string(), nimNip: z.string().nullable() }),
  reviewedBy: z.object({ id: z.uuid(), name: z.string() }).nullable(),
});

export const MineQuery = PaginationQuery.extend({ status: ReportStatusEnum.optional() });
export const DeleteResponse = z.object({ success: z.literal(true) });

/** Field teks pada multipart POST /reports (bagian `photo` opsional). */
export const CreateFields = z.object({
  roomId: z.uuid(),
  category: CategoryEnum,
  description: z.string().trim().max(1000).optional(),
  claimedStatus: StatusEnum.optional(),
}).superRefine((b, ctx) => {
  if (b.category === 'STATUS_MISMATCH' && !b.claimedStatus) ctx.addIssue({ code: 'custom', path: ['claimedStatus'], message: 'Pilih status yang benar' });
  if (b.category !== 'STATUS_MISMATCH' && b.claimedStatus) ctx.addIssue({ code: 'custom', path: ['claimedStatus'], message: 'Hanya untuk laporan status tidak sesuai' });
  if ((b.category === 'OTHER' || b.category === 'FACILITY_DAMAGE') && (b.description?.length ?? 0) < 5) ctx.addIssue({ code: 'custom', path: ['description'], message: 'Jelaskan masalahnya (min. 5 karakter)' });
});

// ── Moderasi ──
export const ModerationQuery = PaginationQuery.extend({
  tab: z.enum(['pending', 'history']).default('pending').describe('pending = antrean (terlama dulu); history = sudah ditinjau (terbaru dulu)'),
  status: z.enum(['VALID', 'INVALID']).optional().describe('filter tab history'),
  category: CategoryEnum.optional(),
  roomId: z.uuid().optional(),
  q: z.string().trim().max(100).optional().describe('cari kode laporan / nama pelapor / ruangan'),
});
export const ModerationResponse = z.object({
  data: z.array(AdminReportDto),
  meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number(), totalPages: z.number() }),
  counts: z.object({ pending: z.number().int(), valid: z.number().int(), invalid: z.number().int(), openAnomalies: z.number().int() }),
});
export const ValidBody = z.object({ note: z.string().trim().max(500).optional() });
export const InvalidBody = z.object({ reason: z.string().trim().min(3, 'Alasan wajib diisi').max(500) });
export const ReviewResponse = z.object({ report: AdminReportDto, statusApplied: z.boolean().describe('true bila status ruangan dikoreksi (laporan valid bertipe status tidak sesuai)') });

export const AnomalyDto = z.object({
  id: z.uuid(), type: z.enum(['LONG_DURATION', 'SHORT_DURATION', 'OVER_LIMIT', 'STATUS_FLAPPING']), detail: z.string().nullable(),
  room: RoomRef, reservation: z.object({ id: z.uuid(), code: z.string(), startsAt: iso, endsAt: iso, user: z.object({ id: z.uuid(), name: z.string() }) }).nullable(),
  createdAt: iso, resolvedAt: iso.nullable(),
});
export const AnomalyQuery = PaginationQuery.extend({ status: z.enum(['open', 'resolved']).default('open') });
