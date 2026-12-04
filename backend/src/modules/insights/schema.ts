import { z } from 'zod';
import { IdParam, RoomCardDto } from '../rooms/schema.js';

export { IdParam };
export const PredictionQuery = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').optional().describe('tanggal WIB; default hari ini') });
export const PredictionDto = z.object({
  roomId: z.uuid(), date: z.string(), weekday: z.number().int().min(0).max(6).describe('0=Senin … 6=Minggu'),
  sampleWeeks: z.number().int().describe('jumlah hari-yang-sama pada 8 minggu terakhir yang dipakai sebagai sampel'),
  activeWeeks: z.number().int().describe('berapa hari sampel yang ruangan ini punya aktivitas'),
  confidence: z.enum(['LOW', 'MEDIUM', 'HIGH']).describe('dari activeWeeks: ≥6 HIGH, ≥3 MEDIUM, selain itu LOW (ruangan tanpa riwayat = LOW)'),
  hours: z.array(z.object({ hour: z.number().int(), probability: z.number().describe('0–1 peluang ruangan terisi pada jam itu'), level: z.enum(['LOW', 'MEDIUM', 'HIGH']), known: z.boolean().describe('true = sudah ada pemesanan/jadwal kalender pasti (peluang 1)') })),
  bestHours: z.array(z.number().int()).describe('hingga 3 jam paling lengang (yang belum lewat bila hari ini)'),
});

export const RecoQuery = z.object({
  minCapacity: z.coerce.number().int().min(1).max(5000).optional(),
  building: z.string().trim().max(60).optional().describe('id (uuid) atau kode gedung'),
  facilities: z.union([z.string(), z.array(z.string())]).optional().transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean))),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});
export const RecoDto = z.object({
  data: z.array(RoomCardDto.extend({ score: z.number().int(), reasons: z.array(z.string()) })),
  basis: z.object({ personalized: z.boolean().describe('false = pengguna belum punya riwayat (skor tanpa preferensi)'), historySessions: z.number().int() }),
});
