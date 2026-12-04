import type { FastifyInstance } from 'fastify';
import type { PrismaClient, Role } from '@prisma/client';
import { hashPassword } from '../../src/lib/password.js';

export const RUN = Date.now().toString(36);
export const PW = 'Sandi-Tes-123';
export const emailOf = (tag: string, role: Role = 'STUDENT') => `t5-${RUN}-${tag}@${role === 'ADMIN' ? 'telkomuniversity.ac.id' : 'student.telkomuniversity.ac.id'}`;

export async function makeUser(db: PrismaClient, tag: string, o: { role?: Role; isActive?: boolean; mustChange?: boolean; password?: string } = {}) {
  const role = o.role ?? 'STUDENT';
  return db.user.create({ data: { name: `Tes ${tag} ${RUN}`, email: emailOf(tag, role), passwordHash: await hashPassword(o.password ?? PW), role, isActive: o.isActive ?? true, mustChangePassword: o.mustChange ?? false } });
}

export async function login(app: FastifyInstance, email: string, password = PW) {
  const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password } });
  return { res: r, body: r.json(), auth: { authorization: `Bearer ${r.json().accessToken}` } };
}

/**
 * Hapus semua data uji (email t5-<RUN>-…). audit_logs append-only → trigger dimatikan sementara
 * di dalam satu transaksi (rollback otomatis memulihkan trigger bila gagal).
 */
export async function purgeTestUsers(db: PrismaClient, run = RUN) {
  const pattern = `t5-${run}-%`;
  await db.$transaction(async (tx) => {
    const ids = (await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM users WHERE email LIKE ${pattern} OR name LIKE ${`Tes % ${run}`}`).map((r) => r.id);
    await tx.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER USER');
    if (ids.length) {
      await tx.$executeRaw`DELETE FROM audit_logs WHERE actor_id::text = ANY(${ids}) OR entity_id = ANY(${ids})`;
      await tx.$executeRaw`DELETE FROM reservations WHERE user_id::text = ANY(${ids})`;
      await tx.$executeRaw`DELETE FROM users WHERE id::text = ANY(${ids})`;
    }
    await tx.$executeRaw`DELETE FROM audit_logs WHERE action = 'auth.login_failed' AND (after->>'email' LIKE ${pattern} OR after->>'email' LIKE 'nope-%')`;
    await tx.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER USER');
  });
}
