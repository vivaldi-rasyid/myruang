import { z } from 'zod';
import { PasswordSchema } from '../../lib/password.js';
import { PaginationQuery } from '../../lib/schemas.js';
import { UserDto } from '../auth/schema.js';

export { UserDto };
const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Format email tidak valid'));
const nimNip = z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9.-]+$/, 'Hanya huruf, angka, titik, strip');

export const ListQuery = PaginationQuery.extend({
  q: z.string().trim().max(100).optional().describe('cari nama / email / NIM-NIP'),
  role: z.enum(['STUDENT', 'ADMIN']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  sort: z.enum(['name', 'createdAt', 'lastLoginAt']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
export const IdParam = z.object({ id: z.uuid() });

export const CreateBody = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  nimNip: nimNip.optional(),
  role: z.enum(['STUDENT', 'ADMIN']).default('STUDENT'),
  password: PasswordSchema.optional().describe('kosong = dibuat otomatis & dikembalikan sekali'),
});
export const UpdateBody = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  nimNip: nimNip.nullable().optional(),
  role: z.enum(['STUDENT', 'ADMIN']).optional(),
}).refine((b) => Object.keys(b).length > 0, 'Minimal satu field diubah');
export const ActiveBody = z.object({ isActive: z.boolean() });

export const CreateResponse = z.object({ user: UserDto, temporaryPassword: z.string().optional() });
export const ActiveResponse = z.object({ user: UserDto, cancelledReservations: z.number().int() });
export const ResetResponse = z.object({ temporaryPassword: z.string() });
export const DeleteResponse = z.object({ success: z.literal(true), cancelledReservations: z.number().int() });
