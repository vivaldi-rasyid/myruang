import { z } from 'zod';
import { PasswordSchema } from '../../lib/password.js';

export const UserDto = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  nimNip: z.string().nullable(),
  role: z.enum(['STUDENT', 'ADMIN']),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type UserDto = z.infer<typeof UserDto>;

export const LoginBody = z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(1).max(200) });
export const RefreshBody = z.object({ refreshToken: z.string().min(20).max(200) });
export const ChangePasswordBody = z.object({ currentPassword: z.string().min(1).max(200), newPassword: PasswordSchema });

export const TokenPair = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().describe('detik'),
});
export const LoginResponse = TokenPair.extend({ user: UserDto });
export const Success = z.object({ success: z.literal(true) });

type UserRow = { id: string; name: string; email: string; nimNip: string | null; role: 'STUDENT' | 'ADMIN'; isActive: boolean; mustChangePassword: boolean; lastLoginAt: Date | null; createdAt: Date };
export const toUserDto = (u: UserRow): UserDto => ({
  id: u.id, name: u.name, email: u.email, nimNip: u.nimNip, role: u.role, isActive: u.isActive,
  mustChangePassword: u.mustChangePassword, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, createdAt: u.createdAt.toISOString(),
});
