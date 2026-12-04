import type { Prisma, PrismaClient } from '@prisma/client';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

/** Tulis audit log (append-only). Jangan pernah menyertakan hash/kata sandi di before/after. */
export function writeAudit(db: PrismaClient | Prisma.TransactionClient, e: AuditEntry) {
  return db.auditLog.create({
    data: {
      actorId: e.actorId ?? null, action: e.action, entityType: e.entityType, entityId: e.entityId ?? null,
      before: (e.before ?? undefined) as Prisma.InputJsonValue | undefined,
      after: (e.after ?? undefined) as Prisma.InputJsonValue | undefined,
      ip: e.ip ?? null,
    },
  });
}
