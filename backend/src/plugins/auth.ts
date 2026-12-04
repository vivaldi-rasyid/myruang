import fp from 'fastify-plugin';
import type { FastifyRequest } from 'fastify';
import type { Role } from '@prisma/client';
import { AppError, forbidden, unauthorized } from '../lib/errors.js';
import { verifyAccessToken } from '../modules/auth/tokens.js';

export interface AuthUser { id: string; role: Role; email: string; name: string }

declare module 'fastify' {
  interface FastifyRequest { auth?: AuthUser }
  interface FastifyContextConfig { /** izinkan akun dengan kata sandi sementara (mustChangePassword) */ allowMustChange?: boolean }
  interface FastifyInstance {
    authenticate: (req: FastifyRequest) => Promise<void>;
    requireRole: (...roles: Role[]) => (req: FastifyRequest) => Promise<void>;
  }
}

/**
 * Autentikasi: Bearer JWT → cek ke DB tiap permintaan (akun nonaktif/dihapus/ganti peran berlaku seketika, FR-A03).
 * Akun bersandi sementara hanya boleh ke rute dengan `config: { allowMustChange: true }`.
 */
export default fp(async (app) => {
  app.decorate('authenticate', async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) throw unauthorized();
    let claims;
    try { claims = await verifyAccessToken(h.slice(7)); } catch { throw new AppError(401, 'INVALID_TOKEN', 'Token tidak valid atau kedaluwarsa.'); }
    const u = await app.prisma.user.findUnique({ where: { id: claims.sub }, select: { id: true, role: true, email: true, name: true, isActive: true, deletedAt: true, mustChangePassword: true } });
    if (!u || !u.isActive || u.deletedAt) throw new AppError(401, 'ACCOUNT_DISABLED', 'Akun tidak aktif.');
    if (u.mustChangePassword && !req.routeOptions.config?.allowMustChange) throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Ganti kata sandi sementara Anda terlebih dahulu.');
    req.auth = { id: u.id, role: u.role, email: u.email, name: u.name };
  });
  app.decorate('requireRole', (...roles: Role[]) => async (req: FastifyRequest) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw forbidden();
  });
}, { name: 'auth', dependencies: ['prisma'] });
