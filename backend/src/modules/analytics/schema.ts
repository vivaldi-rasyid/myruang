import { z } from 'zod';
import { PaginationQuery } from '../../lib/schemas.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD');
export const RangeQuery = z.object({
  from: date.optional().describe('tanggal awal (WIB, inklusif); default 29 hari sebelum `to`'),
  to: date.optional().describe('tanggal akhir (WIB, inklusif); default hari ini'),
  buildingId: z.uuid().optional(), roomId: z.uuid().optional(),
});
export const UtilizationQuery = RangeQuery.merge(PaginationQuery);
export const ExportQuery = RangeQuery.extend({ format: z.enum(['xlsx', 'csv']).default('xlsx') });

export const UtilizationDto = z.object({
  range: z.object({ from: z.string(), to: z.string(), days: z.number().int() }),
  kpi: z.object({
    sessions: z.number().int(), hoursUsed: z.number(), avgDurationMin: z.number(), uniqueUsers: z.number().int(), rooms: z.number().int(),
    utilizationRate: z.number().describe('0–1: jam terpakai ÷ (ruangan × hari × 14 jam operasional 07:00–21:00), maks 1'),
  }),
  byRoom: z.array(z.object({ roomId: z.uuid(), label: z.string(), sessions: z.number().int(), hoursUsed: z.number() })),
  byDay: z.array(z.object({ date: z.string(), sessions: z.number().int(), hoursUsed: z.number() })),
  heatmap: z.array(z.object({ dow: z.number().int().min(0).max(6).describe('0=Senin … 6=Minggu'), hour: z.number().int().min(0).max(23), sessions: z.number().int() })),
  table: z.object({
    data: z.array(z.object({ date: z.string(), checkedInAt: z.iso.datetime(), room: z.string(), purpose: z.string().nullable(), user: z.string(), durationMin: z.number() })),
    meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number(), totalPages: z.number() }),
  }),
});

export const CrowdsourcingDto = z.object({
  range: z.object({ from: z.string(), to: z.string(), days: z.number().int() }),
  kpi: z.object({ total: z.number().int(), pending: z.number().int(), valid: z.number().int(), invalid: z.number().int(), validRate: z.number().describe('valid ÷ (valid+invalid), 0–1') }),
  byCategory: z.array(z.object({ category: z.string(), count: z.number().int() })),
  byDay: z.array(z.object({ date: z.string(), count: z.number().int() })),
  topRooms: z.array(z.object({ roomId: z.uuid(), label: z.string(), count: z.number().int() })),
});

export const DashboardDto = z.object({
  rooms: z.object({ total: z.number().int(), available: z.number().int(), occupied: z.number().int(), reserved: z.number().int() }),
  sessionsToday: z.number().int(), activeSessions: z.number().int(), pendingReports: z.number().int(), openAnomalies: z.number().int(),
  last7Days: z.array(z.object({ date: z.string(), sessions: z.number().int(), hoursUsed: z.number() })),
  recentReports: z.array(z.object({ id: z.uuid(), code: z.string(), category: z.string(), status: z.string(), room: z.string(), createdAt: z.iso.datetime() })),
});
