import type { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AppError, notFound } from '../../lib/errors.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { writeAudit } from '../../lib/audit.js';
import type { AuthProvider } from './provider.js';
import { toUserDto } from './schema.js';
import { accessTtlSeconds, hashRefreshToken, newRefreshToken, refreshExpiry, signAccessToken } from './tokens.js';
import { appNow } from '../../lib/clock.js';

export interface ClientInfo { ip?: string; userAgent?: string }

const invalidCreds = () => new AppError(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi tidak sesuai.');
const invalidToken = (code = 'INVALID_TOKEN') => new AppError(401, code, 'Sesi tidak valid. Silakan masuk lagi.');

export class AuthService {
  constructor(private readonly prisma: PrismaClient, private readonly provider: AuthProvider) {}

  private async issue(user: { id: string; role: 'STUDENT' | 'ADMIN' }, client: ClientInfo, familyId: string = randomUUID()) {
    const refreshToken = newRefreshToken();
    const row = await this.prisma.refreshToken.create({
      data: { userId: user.id, familyId, tokenHash: hashRefreshToken(refreshToken), expiresAt: refreshExpiry(), ip: client.ip, userAgent: client.userAgent?.slice(0, 255) },
    });
    return { row, tokens: { accessToken: await signAccessToken(user.id, user.role), refreshToken, tokenType: 'Bearer' as const, expiresIn: accessTtlSeconds } };
  }

  async login(email: string, password: string, client: ClientInfo) {
    const user = await this.provider.authenticate(email, password);
    if (!user) { await writeAudit(this.prisma, { action: 'auth.login_failed', entityType: 'User', after: { email: email.toLowerCase().slice(0, 254) }, ip: client.ip }); throw invalidCreds(); }
    if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'Akun Anda dinonaktifkan. Hubungi admin fasilitas.');
    const updated = await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: appNow() } });
    const { tokens } = await this.issue(updated, client);
    return { ...tokens, user: toUserDto(updated) };
  }

  /** Rotasi: token lama dicabut & diganti. Token lama dipakai lagi (indikasi pencurian) → seluruh family dicabut. */
  async refresh(token: string, client: ClientInfo) {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(token) }, include: { user: true } });
    if (!row) throw invalidToken();
    if (row.revokedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: appNow() } });
      await writeAudit(this.prisma, { actorId: row.userId, action: 'auth.refresh_reuse_detected', entityType: 'User', entityId: row.userId, ip: client.ip });
      throw invalidToken('TOKEN_REUSED');
    }
    if (row.expiresAt <= appNow()) throw invalidToken('TOKEN_EXPIRED');
    if (!row.user.isActive || row.user.deletedAt) throw new AppError(401, 'ACCOUNT_DISABLED', 'Akun tidak aktif.');
    const claimed = await this.prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: appNow() } });
    if (claimed.count !== 1) throw invalidToken('TOKEN_REUSED'); // balapan: permintaan paralel dengan token yang sama
    const { row: next, tokens } = await this.issue(row.user, client, row.familyId);
    await this.prisma.refreshToken.update({ where: { id: row.id }, data: { replacedById: next.id } });
    return tokens;
  }

  async logout(token: string) {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(token) } });
    if (row) await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: appNow() } });
  }

  async me(userId: string) {
    const u = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!u) throw notFound('Akun');
    return toUserDto(u);
  }

  /** Ganti sandi: semua sesi lama dicabut, sesi baru diterbitkan. */
  async changePassword(userId: string, current: string, next: string, client: ClientInfo) {
    const u = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!u) throw notFound('Akun');
    if (!(await verifyPassword(current, u.passwordHash))) throw new AppError(400, 'WRONG_PASSWORD', 'Kata sandi saat ini salah.', [{ path: 'currentPassword', message: 'Salah' }]);
    if (current === next) throw new AppError(400, 'SAME_PASSWORD', 'Kata sandi baru harus berbeda.', [{ path: 'newPassword', message: 'Sama dengan yang lama' }]);
    const updated = await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next), mustChangePassword: false } });
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: appNow() } });
    await writeAudit(this.prisma, { actorId: userId, action: 'auth.password_changed', entityType: 'User', entityId: userId, ip: client.ip });
    const { tokens } = await this.issue(updated, client);
    return tokens;
  }
}
