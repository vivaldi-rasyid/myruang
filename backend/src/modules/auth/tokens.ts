import { createHmac, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { Role } from '@prisma/client';
import { config } from '../../config.js';
import { appNowMs } from '../../lib/clock.js';

const accessKey = new TextEncoder().encode(config.JWT_ACCESS_SECRET);
const ISSUER = 'myruang';

export interface AccessClaims { sub: string; role: Role }

export const accessTtlSeconds = config.ACCESS_TTL_MIN * 60;

export const signAccessToken = (userId: string, role: Role) =>
  new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${config.ACCESS_TTL_MIN}m`)
    .sign(accessKey);

export async function verifyAccessToken(token: string): Promise<AccessClaims> {
  const { payload } = await jwtVerify(token, accessKey, { issuer: ISSUER, algorithms: ['HS256'] });
  if (!payload.sub || (payload.role !== 'ADMIN' && payload.role !== 'STUDENT')) throw new Error('claims');
  return { sub: payload.sub, role: payload.role };
}

/** Refresh token opaque 256-bit; yang disimpan di DB hanya HMAC-nya (kebocoran DB ≠ token valid). */
export const newRefreshToken = () => randomBytes(32).toString('base64url');
export const hashRefreshToken = (token: string) => createHmac('sha256', config.JWT_REFRESH_SECRET).update(token).digest('hex');
export const refreshExpiry = () => new Date(appNowMs() + config.REFRESH_TTL_DAYS * 86_400_000);
