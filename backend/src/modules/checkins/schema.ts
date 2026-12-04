import { z } from 'zod';
import { IdParam, ReservationDto } from '../reservations/schema.js';

export { IdParam, ReservationDto };
export const CheckInBody = z.object({
  qrCode: z.string().trim().min(1).max(100).optional().describe('isi QR ruangan → check-in terverifikasi (A-12)'),
  roomId: z.uuid().optional().describe('tanpa QR (tombol manual) → verified=false'),
  reservationId: z.uuid().optional().describe('check-in ke pemesanan tertentu; kosong = pemesanan jendela aktif di ruangan itu, atau walk-in'),
  durationMinutes: z.number().int().min(15).max(240).optional().describe('walk-in: durasi pakai (default 60, maks 4 jam, A-6)'),
  purpose: z.string().trim().min(1).max(200).optional(),
}).refine((b) => b.qrCode || b.roomId, { message: 'Isi qrCode atau roomId', path: ['qrCode'] });

export const CheckInResponse = z.object({ reservation: ReservationDto, remainingSeconds: z.number().int() });
export const ActiveResponse = z.object({ active: z.object({ reservation: ReservationDto, remainingSeconds: z.number().int() }).nullable() });
export const CheckOutResponse = z.object({ reservation: ReservationDto, earlyBySeconds: z.number().int().describe('selesai lebih awal dari jadwal (0 bila tepat/terlambat)') });
