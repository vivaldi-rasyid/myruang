import type { Prisma, PrismaClient } from '@prisma/client';
import { config } from '../../config.js';
import { writeAudit } from '../../lib/audit.js';
import { AppError, conflict, forbidden, notFound } from '../../lib/errors.js';
import { generateTemporaryPassword, hashPassword } from '../../lib/password.js';
import { pageMeta, skipTake } from '../../lib/schemas.js';
import { toUserDto } from '../auth/schema.js';
import type { z } from 'zod';
import type { ActiveBody, CreateBody, ListQuery, UpdateBody } from './schema.js';
import { appNow } from '../../lib/clock.js';

export interface Actor { id: string; ip?: string }

// Snapshot aman untuk audit (tanpa passwordHash)
const snap = (u: { id: string; name: string; email: string; nimNip: string | null; role: string; isActive: boolean; deletedAt?: Date | null }) =>
  ({ name: u.name, email: u.email, nimNip: u.nimNip, role: u.role, isActive: u.isActive, deleted: !!u.deletedAt });

export class UserAdminService {
  constructor(private readonly prisma: PrismaClient) {}

  private async get(id: string, db: Prisma.TransactionClient | PrismaClient = this.prisma) {
    const u = await db.user.findFirst({ where: { id, deletedAt: null } });
    if (!u) throw notFound('Akun');
    return u;
  }

  /** Domain email harus terdaftar (A-1); admin wajib memakai domain staf, bukan domain mahasiswa. */
  private checkEmailDomain(email: string, role: 'STUDENT' | 'ADMIN') {
    const domain = email.split('@')[1];
    if (!config.allowedEmailDomains.includes(domain)) throw new AppError(400, 'EMAIL_DOMAIN_NOT_ALLOWED', `Gunakan email kampus (${config.allowedEmailDomains.join(', ')}).`, [{ path: 'email', message: 'Domain tidak diizinkan' }]);
    if (role === 'ADMIN' && domain.startsWith('student.')) throw new AppError(400, 'ADMIN_EMAIL_DOMAIN', 'Akun admin harus memakai email staf (@telkomuniversity.ac.id).', [{ path: 'email', message: 'Bukan email staf' }]);
  }

  /** Jangan sampai sistem tanpa admin aktif. */
  private async assertNotLastAdmin(id: string, db: Prisma.TransactionClient | PrismaClient) {
    const others = await db.user.count({ where: { role: 'ADMIN', isActive: true, deletedAt: null, id: { not: id } } });
    if (others === 0) throw conflict('LAST_ADMIN', 'Tidak bisa: ini satu-satunya admin aktif.');
  }

  async list(q: z.infer<typeof ListQuery>) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(q.role && { role: q.role }),
      ...(q.status && { isActive: q.status === 'active' }),
      ...(q.q && { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }, { nimNip: { contains: q.q, mode: 'insensitive' } }] }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: [{ [q.sort]: q.order }, { id: 'asc' }], ...skipTake(q) }),
      this.prisma.user.count({ where }),
    ]);
    return { data: rows.map(toUserDto), meta: pageMeta(q, total) };
  }

  async getOne(id: string) { return toUserDto(await this.get(id)); }

  async create(body: z.infer<typeof CreateBody>, actor: Actor) {
    this.checkEmailDomain(body.email, body.role);
    const temporaryPassword = body.password ? undefined : generateTemporaryPassword();
    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({ data: { name: body.name, email: body.email, nimNip: body.nimNip, role: body.role, passwordHash: await hashPassword(body.password ?? temporaryPassword!), mustChangePassword: true } });
      await writeAudit(tx, { actorId: actor.id, action: 'user.create', entityType: 'User', entityId: created.id, after: snap(created), ip: actor.ip });
      return created;
    });
    return { user: toUserDto(user), ...(temporaryPassword && { temporaryPassword }) };
  }

  async update(id: string, body: z.infer<typeof UpdateBody>, actor: Actor) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.get(id, tx);
      if (body.role && body.role !== before.role) {
        if (id === actor.id) throw forbidden('Anda tidak dapat mengubah peran akun sendiri.');
        if (body.role === 'ADMIN') this.checkEmailDomain(before.email, 'ADMIN');
        if (before.role === 'ADMIN') await this.assertNotLastAdmin(id, tx);
      }
      const after = await tx.user.update({ where: { id }, data: body });
      if (body.role && body.role !== before.role) await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: appNow() } });
      await writeAudit(tx, { actorId: actor.id, action: 'user.update', entityType: 'User', entityId: id, before: snap(before), after: snap(after), ip: actor.ip });
      return toUserDto(after);
    });
  }

  /** Nonaktif/hapus: sesi dicabut & booking mendatang dibatalkan (desain "Nonaktifkan akun?"). */
  private async disable(tx: Prisma.TransactionClient, id: string, actor: Actor) {
    const now = appNow();
    await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } });
    const r = await tx.reservation.updateMany({ where: { userId: id, status: 'CONFIRMED', startsAt: { gt: now } }, data: { status: 'CANCELLED', cancelledAt: now, cancelledById: actor.id } });
    return r.count;
  }

  async setActive(id: string, body: z.infer<typeof ActiveBody>, actor: Actor) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.get(id, tx);
      if (!body.isActive) {
        if (id === actor.id) throw forbidden('Anda tidak dapat menonaktifkan akun sendiri.');
        if (before.role === 'ADMIN') await this.assertNotLastAdmin(id, tx);
      }
      const after = await tx.user.update({ where: { id }, data: { isActive: body.isActive } });
      const cancelled = body.isActive ? 0 : await this.disable(tx, id, actor);
      await writeAudit(tx, { actorId: actor.id, action: body.isActive ? 'user.activate' : 'user.deactivate', entityType: 'User', entityId: id, before: snap(before), after: { ...snap(after), cancelledReservations: cancelled }, ip: actor.ip });
      return { user: toUserDto(after), cancelledReservations: cancelled };
    });
  }

  async resetPassword(id: string, actor: Actor) {
    const temporaryPassword = generateTemporaryPassword();
    await this.prisma.$transaction(async (tx) => {
      await this.get(id, tx);
      await tx.user.update({ where: { id }, data: { passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true } });
      await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: appNow() } });
      await writeAudit(tx, { actorId: actor.id, action: 'user.reset_password', entityType: 'User', entityId: id, ip: actor.ip });
    });
    return { temporaryPassword };
  }

  /** Soft delete (A-4): baris tetap untuk riwayat; email dianonimkan agar bisa dipakai ulang. Email asli ada di audit log. */
  async remove(id: string, actor: Actor) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.get(id, tx);
      if (id === actor.id) throw forbidden('Anda tidak dapat menghapus akun sendiri.');
      if (before.role === 'ADMIN') await this.assertNotLastAdmin(id, tx);
      const cancelled = await this.disable(tx, id, actor);
      await tx.user.update({ where: { id }, data: { deletedAt: appNow(), isActive: false, email: `deleted-${id}@deleted.invalid`, nimNip: null } });
      await writeAudit(tx, { actorId: actor.id, action: 'user.delete', entityType: 'User', entityId: id, before: snap(before), after: { deleted: true, cancelledReservations: cancelled }, ip: actor.ip });
      return { success: true as const, cancelledReservations: cancelled };
    });
  }
}
