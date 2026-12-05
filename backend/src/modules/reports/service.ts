import { randomInt } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { writeAudit } from '../../lib/audit.js';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import { notifyAdmins, notifyUser } from '../../lib/notify.js';
import { manualTtlMinutes } from '../../lib/room-status.js';
import { pageMeta, skipTake } from '../../lib/schemas.js';
import { removeUploaded, saveImage, sniffImage } from '../../lib/uploads.js';
import type { Realtime } from '../../plugins/realtime.js';
import type { Actor } from '../users/service.js';
import type { AnomalyQuery, CreateFields, MineQuery, ModerationQuery } from './schema.js';
import { appNow, appNowMs } from '../../lib/clock.js';

export const MAX_PENDING_PER_USER = 5;
const MIN = 60_000;
const roomSel = { select: { id: true, number: true, name: true, floor: true, building: { select: { id: true, name: true, code: true } } } } as const;
const reportInclude = { room: roomSel, author: { select: { id: true, name: true, nimNip: true } }, reviewedBy: { select: { id: true, name: true } } } satisfies Prisma.ReportInclude;
type ReportRow = Prisma.ReportGetPayload<{ include: typeof reportInclude }>;

const dto = (r: ReportRow) => ({
  id: r.id, code: r.code, category: r.category, description: r.description, photoUrl: r.photoUrl, claimedStatus: r.claimedStatus,
  status: r.status, adminNote: r.adminNote, room: r.room, createdAt: r.createdAt.toISOString(), reviewedAt: r.reviewedAt?.toISOString() ?? null,
});
const adminDto = (r: ReportRow) => ({ ...dto(r), author: r.author, reviewedBy: r.reviewedBy });
const roomLabel = (r: ReportRow) => `${r.room.building.code} ${r.room.number}`;
const STATUS_ID = { AVAILABLE: 'Tersedia', OCCUPIED: 'Terisi', RESERVED: 'Dipesan' } as const;

async function newCode(db: Prisma.TransactionClient | PrismaClient) {
  for (let i = 0; i < 8; i++) {
    const code = `RP-${randomInt(10000, 100000)}`;
    if (!(await db.report.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  return `RP-${appNowMs().toString(36).toUpperCase()}`;
}

/** FR-U05 — laporan mahasiswa. */
export class ReportService {
  constructor(private readonly prisma: PrismaClient, private readonly rt: Realtime) {}

  async create(userId: string, f: z.infer<typeof CreateFields>, photo: Buffer | null) {
    let ext: string | undefined;
    if (photo) {
      ext = sniffImage(photo);
      if (!ext) throw new AppError(400, 'INVALID_IMAGE', 'Foto harus berupa gambar JPG, PNG, atau WebP yang valid.', [{ path: 'photo', message: 'Bukan gambar valid' }]);
    }
    const room = await this.prisma.room.findFirst({ where: { id: f.roomId, deletedAt: null, isActive: true }, select: { id: true } });
    if (!room) throw notFound('Ruangan');
    const pending = await this.prisma.report.findMany({ where: { userId, status: 'PENDING' }, select: { roomId: true, category: true } });
    if (pending.some((p) => p.roomId === f.roomId && p.category === f.category)) throw conflict('DUPLICATE_REPORT', 'Anda sudah mengirim laporan serupa untuk ruangan ini yang masih menunggu ditinjau.');
    if (pending.length >= MAX_PENDING_PER_USER) throw conflict('REPORT_LIMIT', `Maksimal ${MAX_PENDING_PER_USER} laporan menunggu ditinjau sekaligus.`);

    const photoUrl = photo && ext ? await saveImage('reports', photo, ext) : null;
    let row: ReportRow;
    try {
      row = await this.prisma.report.create({
        data: { code: await newCode(this.prisma), roomId: f.roomId, userId, category: f.category, description: f.description || null, claimedStatus: f.claimedStatus ?? null, photoUrl },
        include: reportInclude,
      });
    } catch (e) { await removeUploaded(photoUrl); throw e; }
    void notifyAdmins(this.prisma, this.rt, { type: 'ADMIN_ALERT', title: 'Laporan baru', body: `${row.author.name} melaporkan ${roomLabel(row)} (${row.code}).`, data: { reportId: row.id, code: row.code } });
    return dto(row);
  }

  async mine(userId: string, q: z.infer<typeof MineQuery>) {
    const where: Prisma.ReportWhereInput = { userId, ...(q.status && { status: q.status }) };
    const [rows, total] = await Promise.all([
      this.prisma.report.findMany({ where, include: reportInclude, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], ...skipTake(q) }),
      this.prisma.report.count({ where }),
    ]);
    return { data: rows.map(dto), meta: pageMeta(q, total) };
  }

  async getOne(id: string, userId: string) {
    const r = await this.prisma.report.findFirst({ where: { id, userId }, include: reportInclude });
    if (!r) throw notFound('Laporan');
    return dto(r);
  }

  /** Pelapor boleh membatalkan selama masih PENDING (hapus laporan + foto). */
  async cancel(id: string, userId: string) {
    const r = await this.prisma.report.findFirst({ where: { id, userId } });
    if (!r) throw notFound('Laporan');
    if (r.status !== 'PENDING') throw conflict('ALREADY_REVIEWED', 'Laporan sudah ditinjau admin dan tidak dapat dibatalkan.');
    const del = await this.prisma.report.deleteMany({ where: { id, status: 'PENDING' } });
    if (del.count === 0) throw conflict('ALREADY_REVIEWED', 'Laporan sudah ditinjau admin dan tidak dapat dibatalkan.');
    await removeUploaded(r.photoUrl);
    return { success: true as const };
  }
}

/** FR-A02 — moderasi laporan + antrean anomali check-in. */
export class ModerationService {
  constructor(private readonly prisma: PrismaClient, private readonly rt: Realtime) {}

  async list(q: z.infer<typeof ModerationQuery>) {
    const where: Prisma.ReportWhereInput = {
      status: q.tab === 'pending' ? 'PENDING' : { in: q.status ? [q.status] : ['VALID', 'INVALID'] },
      ...(q.category && { category: q.category }), ...(q.roomId && { roomId: q.roomId }),
      ...(q.q && { OR: [
        { code: { contains: q.q, mode: 'insensitive' } }, { author: { name: { contains: q.q, mode: 'insensitive' } } },
        { room: { number: { contains: q.q, mode: 'insensitive' } } }, { room: { name: { contains: q.q, mode: 'insensitive' } } }, { room: { building: { code: { contains: q.q, mode: 'insensitive' } } } },
      ] }),
    };
    const [rows, total, pending, valid, invalid, openAnomalies] = await Promise.all([
      this.prisma.report.findMany({ where, include: reportInclude, orderBy: q.tab === 'pending' ? [{ createdAt: 'asc' }, { id: 'asc' }] : [{ reviewedAt: 'desc' }, { id: 'asc' }], ...skipTake(q) }),
      this.prisma.report.count({ where }),
      this.prisma.report.count({ where: { status: 'PENDING' } }), this.prisma.report.count({ where: { status: 'VALID' } }), this.prisma.report.count({ where: { status: 'INVALID' } }),
      this.prisma.anomalyFlag.count({ where: { resolvedAt: null } }),
    ]);
    return { data: rows.map(adminDto), meta: pageMeta(q, total), counts: { pending, valid, invalid, openAnomalies } };
  }

  async getOne(id: string) {
    const r = await this.prisma.report.findUnique({ where: { id }, include: reportInclude });
    if (!r) throw notFound('Laporan');
    return adminDto(r);
  }

  /** Tinjau sekali (PENDING → VALID/INVALID). Valid + "status tidak sesuai" → koreksi status ruangan (override admin berbatas TTL manual). */
  async review(id: string, decision: 'VALID' | 'INVALID', note: string | undefined, actor: Actor) {
    const ttl = await manualTtlMinutes(this.prisma);
    const out = await this.prisma.$transaction(async (tx) => {
      const r = await tx.report.findUnique({ where: { id }, include: reportInclude });
      if (!r) throw notFound('Laporan');
      if (r.status !== 'PENDING') throw conflict('ALREADY_REVIEWED', 'Laporan ini sudah ditinjau.');
      const now = appNow();
      // klaim atomik: hanya satu admin yang berhasil meninjau
      const claimed = await tx.report.updateMany({ where: { id, status: 'PENDING' }, data: { status: decision, reviewedById: actor.id, reviewedAt: now, adminNote: note || null } });
      if (claimed.count === 0) throw conflict('ALREADY_REVIEWED', 'Laporan ini sudah ditinjau.');
      let applied = false;
      if (decision === 'VALID' && r.category === 'STATUS_MISMATCH' && r.claimedStatus) {
        await tx.roomStatusEvent.create({ data: { roomId: r.roomId, status: r.claimedStatus, source: 'ADMIN', priority: 100, userId: actor.id, startsAt: now, expiresAt: new Date(now.getTime() + ttl * MIN), note: `Validasi laporan ${r.code}` } });
        applied = true;
      }
      await writeAudit(tx, { actorId: actor.id, action: decision === 'VALID' ? 'report.validate' : 'report.invalidate', entityType: 'Report', entityId: id, before: { status: 'PENDING' }, after: { status: decision, note: note ?? null, code: r.code, statusApplied: applied }, ip: actor.ip });
      const updated = await tx.report.findUniqueOrThrow({ where: { id }, include: reportInclude });
      return { updated, applied };
    });
    const r = out.updated;
    if (out.applied) void this.rt.roomChanged(r.roomId);
    await notifyUser(this.prisma, this.rt, r.author.id, decision === 'VALID'
      ? { type: 'REPORT_VALIDATED', title: 'Laporan Anda valid', body: `Laporan ${r.code} untuk ${roomLabel(r)} divalidasi admin.${out.applied && r.claimedStatus ? ` Status ruangan dikoreksi menjadi ${STATUS_ID[r.claimedStatus]}.` : ''} Terima kasih!`, data: { reportId: r.id, code: r.code } }
      : { type: 'REPORT_REJECTED', title: 'Laporan Anda ditolak', body: `Laporan ${r.code} untuk ${roomLabel(r)} dinyatakan tidak valid: ${note}`, data: { reportId: r.id, code: r.code } });
    return { report: adminDto(r), statusApplied: out.applied };
  }

  // ── Anomali check-in (FR-A02 "validasi check-in"; deteksi otomatis = FR-X02, Unit 5E) ──
  async anomalies(q: z.infer<typeof AnomalyQuery>) {
    const where: Prisma.AnomalyFlagWhereInput = { resolvedAt: q.status === 'open' ? null : { not: null } };
    const [rows, total] = await Promise.all([
      this.prisma.anomalyFlag.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], ...skipTake(q), include: { room: roomSel, reservation: { select: { id: true, code: true, startsAt: true, endsAt: true, user: { select: { id: true, name: true } } } } } }),
      this.prisma.anomalyFlag.count({ where }),
    ]);
    return {
      data: rows.map((a) => ({
        id: a.id, type: a.type, detail: a.detail, room: a.room, createdAt: a.createdAt.toISOString(), resolvedAt: a.resolvedAt?.toISOString() ?? null,
        reservation: a.reservation && { id: a.reservation.id, code: a.reservation.code, startsAt: a.reservation.startsAt.toISOString(), endsAt: a.reservation.endsAt.toISOString(), user: a.reservation.user },
      })),
      meta: pageMeta(q, total),
    };
  }

  async resolveAnomaly(id: string, actor: Actor) {
    return this.prisma.$transaction(async (tx) => {
      const a = await tx.anomalyFlag.findUnique({ where: { id } });
      if (!a) throw notFound('Anomali');
      if (a.resolvedAt) throw conflict('ALREADY_RESOLVED', 'Anomali ini sudah ditandai selesai.');
      await tx.anomalyFlag.update({ where: { id }, data: { resolvedAt: appNow(), resolvedById: actor.id } });
      await writeAudit(tx, { actorId: actor.id, action: 'anomaly.resolve', entityType: 'AnomalyFlag', entityId: id, before: { type: a.type }, ip: actor.ip });
      return { success: true as const };
    });
  }
}
