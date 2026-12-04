import type { PrismaClient, User } from '@prisma/client';
import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';
import { verifyAgainstDummy, verifyPassword } from '../../lib/password.js';

/**
 * A-1: autentikasi lewat adapter. Default `local` (email kampus + kata sandi bcrypt).
 * Adapter `oidc` (SSO Tel-U) tinggal mengimplementasikan antarmuka ini — hasilnya tetap User lokal,
 * sehingga RBAC, refresh token, dan audit tidak berubah.
 */
export interface AuthProvider {
  readonly name: string;
  /** Kembalikan User bila kredensial benar, null bila salah. Tidak boleh membedakan "email tak ada" vs "sandi salah". */
  authenticate(email: string, password: string): Promise<User | null>;
}

export class LocalAuthProvider implements AuthProvider {
  readonly name = 'local';
  constructor(private readonly prisma: PrismaClient) {}
  async authenticate(email: string, password: string) {
    const user = await this.prisma.user.findFirst({ where: { email: email.toLowerCase(), deletedAt: null } });
    if (!user) { await verifyAgainstDummy(password); return null; }
    return (await verifyPassword(password, user.passwordHash)) ? user : null;
  }
}

/** Kerangka SSO OIDC: belum diaktifkan (butuh kredensial IdP Tel-U — risiko R-2). */
export class OidcAuthProvider implements AuthProvider {
  readonly name = 'oidc';
  async authenticate(): Promise<User | null> {
    throw new AppError(501, 'NOT_IMPLEMENTED', 'Login SSO belum dikonfigurasi.');
  }
}

export const createAuthProvider = (prisma: PrismaClient): AuthProvider =>
  config.AUTH_PROVIDER === 'oidc' ? new OidcAuthProvider() : new LocalAuthProvider(prisma);
