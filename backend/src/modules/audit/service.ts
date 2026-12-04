import type { Prisma, PrismaClient } from '@prisma/client';
import { AppError } from '../../lib/errors.js';
import { pageMeta, skipTake } from '../../lib/schemas.js';
import { wibDayStart } from '../reservations/service.js';
import type { z } from 'zod';
import type { AuditQuery } from './schema.js';

const DAY = 24 * 3_600_000;

/** Baca audit log (append-only; tidak ada ubah/hapus). Hanya dipakai rute ADMIN. */
export class AuditService {
  constructor(private db: PrismaClient) {}

  async list(q: z.infer<typeof AuditQuery>) {
    const from = q.from ? wibDayStart(q.from) : undefined;
    const to = q.to ? new Date(wibDayStart(q.to).getTime() + DAY) : undefined;
    if (from && to && from >= to) throw new AppError(400, 'INVALID_RANGE', 'Tanggal awal harus sebelum tanggal akhir.');
    const where: Prisma.AuditLogWhereInput = {
      ...(q.action ? { action: { startsWith: q.action } } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.db.auditLog.count({ where }),
      this.db.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...skipTake(q), include: { actor: { select: { id: true, name: true, email: true } } } }),
    ]);
    return {
      data: rows.map((r) => ({
        id: r.id, createdAt: r.createdAt.toISOString(), actor: r.actor, action: r.action, entityType: r.entityType, entityId: r.entityId,
        before: r.before ?? null, after: r.after ?? null, ip: r.ip,
      })),
      meta: pageMeta(q, total),
    };
  }
}
