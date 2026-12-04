import { z } from 'zod';
import { PaginationQuery } from '../../lib/schemas.js';
import { BusySlotDto, IdParam } from '../rooms/schema.js';

export { IdParam, BusySlotDto };
const iso = z.iso.datetime();

export const ReservationDto = z.object({
  id: z.uuid(),
  code: z.string().describe('kode tampilan, mis. MR-20481'),
  kind: z.enum(['BOOKING', 'WALK_IN']),
  status: z.enum(['CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW']),
  room: z.object({ id: z.uuid(), number: z.string(), name: z.string().nullable(), floor: z.number().int(), building: z.object({ id: z.uuid(), name: z.string(), code: z.string() }) }),
  startsAt: iso, endsAt: iso,
  purpose: z.string().nullable(),
  checkedInAt: iso.nullable(), checkedOutAt: iso.nullable(),
  checkInVerified: z.boolean(), autoCheckedOut: z.boolean(),
  cancelledAt: iso.nullable(),
  checkInOpensAt: iso.describe('check-in dibuka mulai waktu ini (mulai − `checkin.open_minutes_before`)'),
  createdAt: iso,
  user: z.object({ id: z.uuid(), name: z.string() }).optional().describe('hanya pada respons admin'),
});

export const CreateBody = z.object({
  roomId: z.uuid(),
  startsAt: z.iso.datetime().describe('UTC ISO-8601; boleh sampai 5 menit lalu (booking "sekarang")'),
  durationMinutes: z.number().int().min(15).max(240).describe('15–240 mnt (maks mengikuti setting & A-6)'),
  purpose: z.string().trim().min(1).max(200).optional().describe('untuk apa ruangan dipakai (A-15)'),
});
export const MineQuery = PaginationQuery.extend({
  tab: z.enum(['upcoming', 'active', 'history']).default('upcoming').describe('Mendatang / Berlangsung / Riwayat (layar My bookings)'),
});
export const CancelResponse = z.object({ reservation: ReservationDto });

export const AvailabilityQuery = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format YYYY-MM-DD').describe('tanggal (zona WIB)') });
export const AvailabilityDto = z.object({ roomId: z.uuid(), date: z.string(), busy: z.array(BusySlotDto), maxDurationMinutes: z.number().int(), checkInOpensMinutesBefore: z.number().int() });

export const AdminListQuery = PaginationQuery.extend({
  roomId: z.uuid().optional(), userId: z.uuid().optional(),
  status: z.enum(['CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
  from: z.iso.datetime().optional(), to: z.iso.datetime().optional(),
});
export const AdminCancelBody = z.object({ reason: z.string().trim().max(300).optional() });
