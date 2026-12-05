import type { PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import { numSetting, SETTINGS } from '../../lib/settings.js';
import type { Realtime } from '../../plugins/realtime.js';
import { findBlock, newReservationCode, resInclude, toDto } from '../reservations/service.js';
import type { CheckInBody } from './schema.js';
import { appNow } from '../../lib/clock.js';

const MIN = 60_000;
const DEFAULT_WALKIN_MIN = 60;

/** FR-U04 — check-in (QR/manual), walk-in, check-out. */
export class CheckinService {
  constructor(private readonly prisma: PrismaClient, private readonly rt: Realtime) {}

  async checkIn(userId: string, body: z.infer<typeof CheckInBody>) {
    const now = appNow();
    const [open, maxDur] = await Promise.all([numSetting(this.prisma, ...SETTINGS.openMinutesBefore), numSetting(this.prisma, ...SETTINGS.maxDurationMinutes)]);

    // 1) ruangan: QR (terverifikasi) atau roomId (manual)
    let roomId = body.roomId;
    if (body.qrCode) {
      const byQr = await this.prisma.room.findFirst({ where: { qrCode: body.qrCode, deletedAt: null, isActive: true }, select: { id: true } });
      if (!byQr) throw new AppError(404, 'QR_INVALID', 'Kode QR tidak dikenali. Pastikan memindai QR ruangan MyRuang.');
      if (body.roomId && body.roomId !== byQr.id) throw new AppError(400, 'QR_MISMATCH', 'QR tidak sesuai dengan ruangan yang dipilih.');
      roomId = byQr.id;
    }
    const verified = !!body.qrCode;
    const room = await this.prisma.room.findFirst({ where: { id: roomId, deletedAt: null, isActive: true }, select: { id: true } });
    if (!room) throw notFound('Ruangan');

    const res = await this.prisma.$transaction(async (tx) => {
      // sesi lama milik user yang sudah lewat waktu → selesai otomatis (sebelum dicek "sudah check-in")
      await tx.$executeRaw`UPDATE reservations SET status = 'COMPLETED'::"ReservationStatus", auto_checked_out = true, checked_out_at = ends_at, updated_at = now() WHERE user_id = ${userId}::uuid AND status = 'CHECKED_IN'::"ReservationStatus" AND ends_at <= ${now}`;
      const active = await tx.reservation.findFirst({ where: { userId, status: 'CHECKED_IN' }, select: { code: true } });
      if (active) throw conflict('ALREADY_CHECKED_IN', `Anda masih check-in (${active.code}). Check out dulu.`);

      // 2) pemesanan sendiri yang jendelanya terbuka (atau yang dipilih eksplisit)
      const booking = body.reservationId
        ? await tx.reservation.findFirst({ where: { id: body.reservationId, userId, roomId: room.id } })
        : await tx.reservation.findFirst({ where: { userId, roomId: room.id, status: 'CONFIRMED', startsAt: { lte: new Date(now.getTime() + open * MIN) }, endsAt: { gt: now } }, orderBy: { startsAt: 'asc' } });
      if (body.reservationId) {
        if (!booking) throw notFound('Pemesanan');
        if (booking.status !== 'CONFIRMED') throw conflict('NOT_CHECKIN_ELIGIBLE', 'Pemesanan ini tidak dapat di-check-in (sudah dibatalkan/selesai/aktif).');
        if (booking.endsAt <= now) throw conflict('BOOKING_EXPIRED', 'Waktu pemesanan sudah lewat.');
        const opensAt = new Date(booking.startsAt.getTime() - open * MIN);
        if (now < opensAt) throw new AppError(409, 'CHECKIN_TOO_EARLY', `Check-in dibuka ${open} menit sebelum mulai (pukul ${opensAt.toISOString()}).`, [{ path: 'opensAt', message: opensAt.toISOString() }]);
      }

      if (booking) {
        // pemakai sebelumnya masih check-in di ruangan ini? (booking berurutan) — exclusion mencegah tumpang tindih, tapi sesi lama yang lewat waktu harus dibereskan
        return tx.reservation.update({ where: { id: booking.id }, data: { status: 'CHECKED_IN', checkedInAt: now, checkInVerified: verified, ...(body.purpose && { purpose: body.purpose }) }, include: resInclude });
      }

      // 3) walk-in
      const dur = body.durationMinutes ?? DEFAULT_WALKIN_MIN;
      if (dur > maxDur) throw new AppError(400, 'DURATION_TOO_LONG', `Durasi maksimal ${maxDur} menit.`, [{ path: 'durationMinutes', message: `Maks ${maxDur} menit` }]);
      const latestAdmin = await tx.roomStatusEvent.findFirst({ where: { roomId: room.id, source: 'ADMIN', startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }] });
      if (latestAdmin && latestAdmin.status !== 'AVAILABLE') throw conflict('ROOM_BLOCKED', 'Ruangan sedang ditutup/ditahan oleh admin.');
      const end = new Date(now.getTime() + dur * MIN);
      const block = await findBlock(tx, room.id, now, end);
      if (block) {
        const free = Math.floor((block.at.getTime() - now.getTime()) / MIN);
        if (free <= 0) throw conflict('SLOT_TAKEN', block.source === 'CALENDAR' ? 'Ruangan sedang dipakai jadwal kalender.' : 'Ruangan sedang dipakai atau sudah dipesan.');
        throw new AppError(409, 'DURATION_TOO_LONG', `Ruangan dipesan/terjadwal ${free} menit lagi. Kurangi durasi (maks ${free} menit).`, [{ path: 'durationMinutes', message: `Maks ${free} menit` }]);
      }
      return tx.reservation.create({
        data: { code: await newReservationCode(tx), roomId: room.id, userId, kind: 'WALK_IN', startsAt: now, endsAt: end, purpose: body.purpose ?? null, status: 'CHECKED_IN', checkedInAt: now, checkInVerified: verified },
        include: resInclude,
      });
    });
    void this.rt.roomChanged(res.roomId);
    return { reservation: toDto(res, open), remainingSeconds: Math.max(0, Math.round((res.endsAt.getTime() - now.getTime()) / 1000)) };
  }

  async active(userId: string) {
    const now = appNow();
    const r = await this.prisma.reservation.findFirst({ where: { userId, status: 'CHECKED_IN', endsAt: { gt: now } }, include: resInclude });
    if (!r) return { active: null };
    const open = await numSetting(this.prisma, ...SETTINGS.openMinutesBefore);
    return { active: { reservation: toDto(r, open), remainingSeconds: Math.max(0, Math.round((r.endsAt.getTime() - now.getTime()) / 1000)) } };
  }

  async checkOut(userId: string, id: string) {
    const now = appNow();
    const r = await this.prisma.reservation.findFirst({ where: { id, userId } });
    if (!r) throw notFound('Pemesanan');
    if (r.status !== 'CHECKED_IN') throw conflict('NOT_CHECKED_IN', 'Anda belum check-in pada pemesanan ini atau sudah check-out.');
    const out = await this.prisma.reservation.update({ where: { id }, data: { status: 'COMPLETED', checkedOutAt: now }, include: resInclude });
    void this.rt.roomChanged(out.roomId);
    const open = await numSetting(this.prisma, ...SETTINGS.openMinutesBefore);
    return { reservation: toDto(out, open), earlyBySeconds: Math.max(0, Math.round((r.endsAt.getTime() - now.getTime()) / 1000)) };
  }
}
