import { z } from 'zod';
import { BusySlotDto } from '../rooms/schema.js';

const iso = z.iso.datetime();
export const IdParam = z.object({ id: z.uuid() });

export const CalendarDto = z.object({
  id: z.uuid(), provider: z.enum(['GOOGLE', 'MOCK']), externalId: z.string(), name: z.string(), accountEmail: z.string().nullable(),
  syncEnabled: z.boolean(), syncIntervalMin: z.number().int(), syncStatus: z.enum(['OK', 'SYNCING', 'FAILED', 'DISABLED']),
  lastSyncAt: iso.nullable(), lastError: z.string().nullable(), hasCredentials: z.boolean().describe('kredensial tidak pernah dikembalikan'),
  rooms: z.array(z.object({ id: z.uuid(), number: z.string(), buildingCode: z.string() })), eventCount: z.number().int(),
});
export const CalendarListDto = z.object({ data: z.array(CalendarDto) });
export const CreateBody = z.object({
  provider: z.enum(['GOOGLE', 'MOCK']),
  externalId: z.string().trim().min(1).max(200).describe('ID kalender (GOOGLE: alamat/ID kalender; MOCK: nama bebas)'),
  name: z.string().trim().min(2).max(100),
  accountEmail: z.email().optional(),
  refreshToken: z.string().min(10).max(2000).optional().describe('GOOGLE: refresh token OAuth (disimpan terenkripsi)'),
  syncIntervalMin: z.number().int().min(1).max(1440).default(15),
  roomIds: z.array(z.uuid()).max(200).default([]),
});
export const UpdateBody = z.object({
  name: z.string().trim().min(2).max(100), syncEnabled: z.boolean(), syncIntervalMin: z.number().int().min(1).max(1440),
  refreshToken: z.string().min(10).max(2000),
}).partial().refine((b) => Object.keys(b).length > 0, 'Minimal satu field diubah');
export const MappingBody = z.object({ roomIds: z.array(z.uuid()).max(200) });
export const SyncResponse = z.object({ ok: z.boolean(), events: z.number().int(), error: z.string().optional(), skipped: z.enum(['BUSY', 'DISABLED', 'NOT_FOUND']).optional(), calendar: CalendarDto });
export const DeleteResponse = z.object({ success: z.literal(true) });

// ── Jadwal gabungan (mahasiswa, FR-U06) ──
export const DayQuery = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').describe('tanggal (WIB)'),
  buildingId: z.uuid().optional(), roomId: z.uuid().optional(),
});
export const MonthQuery = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/, 'Format YYYY-MM').describe('bulan (WIB)') });
export const CalendarState = z.object({
  state: z.enum(['NOT_CONFIGURED', 'OK', 'STALE']).describe('NOT_CONFIGURED = belum ada kalender aktif; STALE = sinkron terakhir gagal (data lama dipakai)'),
  lastSyncAt: iso.nullable(), warning: z.string().nullable(),
});
export const ScheduleItem = BusySlotDto.extend({
  roomId: z.uuid(), roomLabel: z.string(), title: z.string().nullable().describe('hanya event kalender; reservasi tidak membuka identitas pemesan'), mine: z.boolean(),
});
export const ScheduleDto = z.object({ date: z.string(), items: z.array(ScheduleItem), calendar: CalendarState });
export const MonthDto = z.object({ month: z.string(), days: z.array(z.object({ date: z.string(), events: z.number().int(), mine: z.number().int() })), calendar: CalendarState });
