import { z } from 'zod';
import { PaginationQuery, paginated } from '../../lib/schemas.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD');

export const AuditQuery = PaginationQuery.extend({
  action: z.string().trim().max(60).optional().describe('awalan aksi, mis. `room.` atau `user.create`'),
  actorId: z.uuid().optional(),
  from: date.optional().describe('tanggal awal (WIB, inklusif)'),
  to: date.optional().describe('tanggal akhir (WIB, inklusif)'),
});

export const AuditLogDto = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  actor: z.object({ id: z.uuid(), name: z.string(), email: z.string() }).nullable().describe('null = pengguna sudah tidak ada / aksi sistem'),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
  ip: z.string().nullable(),
});
export const AuditListDto = paginated(AuditLogDto);
