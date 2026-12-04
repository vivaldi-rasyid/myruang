import { z } from 'zod';
import { IdParam, StatusDto, StatusEnum } from '../rooms/schema.js';

export { IdParam, StatusDto };
export const StatusBody = z.object({ action: z.enum(['enter', 'leave', 'confirm']).describe('enter = "Saya Masuk", leave = "Saya Keluar", confirm = "Confirm Occupied"') });
export const StatusResponse = z.object({
  status: StatusDto,
  effective: z.boolean().describe('false bila ada sumber berprioritas lebih tinggi (admin / check-in aktif) sehingga laporan Anda tercatat tetapi tidak mengubah status'),
});
export const StatusGetResponse = z.object({ roomId: z.uuid(), status: StatusDto });
export const AdminStatusBody = z.object({
  status: StatusEnum,
  expiresAt: z.iso.datetime().optional().describe('kosong = berlaku sampai dicabut'),
  note: z.string().trim().max(300).optional(),
});
export const AdminStatusResponse = z.object({ status: StatusDto });
