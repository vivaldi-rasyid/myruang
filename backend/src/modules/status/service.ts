import type { PrismaClient, RoomStatus } from '@prisma/client';
import type { z } from 'zod';
import { writeAudit } from '../../lib/audit.js';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import { deriveStatuses, manualTtlMinutes } from '../../lib/room-status.js';
import type { Realtime } from '../../plugins/realtime.js';
import { statusDto } from '../rooms/service.js';
import type { Actor } from '../users/service.js';
import type { AdminStatusBody, StatusBody } from './schema.js';
import { appNow } from '../../lib/clock.js';

const MIN = 60_000;

/** FR-U02 (status) & FR-U03 (crowdsourcing) + override admin. Konflik: server timestamp + prioritas (A-14, COM-3). */
export class StatusService {
  constructor(private readonly prisma: PrismaClient, private readonly rt: Realtime) {}

  private async assertRoom(id: string, activeOnly = true) {
    const r = await this.prisma.room.findFirst({ where: { id, deletedAt: null, ...(activeOnly && { isActive: true }) }, select: { id: true } });
    if (!r) throw notFound('Ruangan');
  }
  private async current(roomId: string) { return (await deriveStatuses(this.prisma, [roomId])).get(roomId)!; }

  async get(roomId: string) {
    await this.assertRoom(roomId);
    return { roomId, status: statusDto(await this.current(roomId)) };
  }

  async act(roomId: string, userId: string, action: z.infer<typeof StatusBody>['action']) {
    await this.assertRoom(roomId);
    const now = appNow();
    const before = await this.current(roomId);
    let status: RoomStatus;
    if (action === 'confirm') {
      if (before.status !== 'OCCUPIED') throw conflict('NOT_OCCUPIED', 'Ruangan tidak sedang terisi, tidak ada yang perlu dikonfirmasi.');
      status = 'OCCUPIED';
    } else if (action === 'enter') status = 'OCCUPIED';
    else {
      const mine = await this.prisma.reservation.findFirst({ where: { userId, roomId, status: 'CHECKED_IN', endsAt: { gt: now } }, select: { id: true } });
      if (mine) throw conflict('USE_CHECKOUT', 'Anda sedang check-in di ruangan ini. Gunakan Check Out.');
      status = 'AVAILABLE';
    }
    const ttl = await manualTtlMinutes(this.prisma);
    await this.prisma.roomStatusEvent.create({ data: { roomId, status, source: 'MANUAL', priority: 60, userId, startsAt: now, expiresAt: new Date(now.getTime() + ttl * MIN), note: action } });
    const after = await this.current(roomId);
    void this.rt.roomChanged(roomId);
    return { status: statusDto(after), effective: after.source === 'MANUAL' };
  }

  async adminSet(roomId: string, body: z.infer<typeof AdminStatusBody>, actor: Actor) {
    await this.assertRoom(roomId, false);
    const now = appNow();
    const exp = body.expiresAt ? new Date(body.expiresAt) : null;
    if (exp && exp <= now) throw new AppError(400, 'VALIDATION_ERROR', 'Waktu berakhir harus di masa depan.', [{ path: 'expiresAt', message: 'Harus di masa depan' }]);
    await this.prisma.$transaction(async (tx) => {
      const ev = await tx.roomStatusEvent.create({ data: { roomId, status: body.status, source: 'ADMIN', priority: 100, userId: actor.id, startsAt: now, expiresAt: exp, note: body.note ?? null } });
      await writeAudit(tx, { actorId: actor.id, action: 'room.status_override', entityType: 'Room', entityId: roomId, after: { eventId: ev.id, status: body.status, expiresAt: exp?.toISOString() ?? null, note: body.note ?? null }, ip: actor.ip });
    });
    void this.rt.roomChanged(roomId);
    return { status: statusDto(await this.current(roomId)) };
  }

  /** Cabut semua override admin yang sedang berlaku (event tetap tersimpan sebagai riwayat). */
  async adminClear(roomId: string, actor: Actor) {
    await this.assertRoom(roomId, false);
    const now = appNow();
    const r = await this.prisma.$transaction(async (tx) => {
      const u = await tx.roomStatusEvent.updateMany({ where: { roomId, source: 'ADMIN', startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, data: { expiresAt: now } });
      await writeAudit(tx, { actorId: actor.id, action: 'room.status_clear', entityType: 'Room', entityId: roomId, after: { cleared: u.count }, ip: actor.ip });
      return u;
    });
    void r;
    void this.rt.roomChanged(roomId);
    return { status: statusDto(await this.current(roomId)) };
  }
}
