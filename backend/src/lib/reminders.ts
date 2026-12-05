import type { PrismaClient } from '@prisma/client';
import type { Realtime } from '../plugins/realtime.js';
import { notifyUser } from './notify.js';
import { numSetting, SETTINGS } from './settings.js';
import { appNow } from './clock.js';

const MIN = 60_000;
const label = (r: { number: string; building: { code: string } }) => `${r.building.code} ${r.number}`;
const roomSel = { select: { number: true, building: { select: { code: true } } } } as const;

async function alreadySent(prisma: PrismaClient, userId: string, type: 'BOOKING_REMINDER' | 'CHECKOUT_REMINDER', reservationId: string) {
  return !!(await prisma.notification.findFirst({ where: { userId, type, data: { path: ['reservationId'], equals: reservationId } }, select: { id: true } }));
}

/**
 * Pengingat (FR-U04, HW-2): sekali per reservasi.
 *  - BOOKING_REMINDER: jendela check-in terbuka (mulai − `checkin.open_minutes_before`); hanya untuk booking yang dibuat sebelum jendela itu.
 *  - CHECKOUT_REMINDER: sisa waktu ≤ `checkout.reminder_minutes_before` (10 mnt) untuk sesi CHECKED_IN.
 * Check-out lebih awal ⇒ status bukan CHECKED_IN ⇒ pengingat tidak dikirim (TC-U04 "early out membatalkan reminder").
 */
export async function sendReminders(prisma: PrismaClient, rt: Realtime, now = appNow()) {
  const [open, before] = await Promise.all([numSetting(prisma, ...SETTINGS.openMinutesBefore), numSetting(prisma, 'checkout.reminder_minutes_before', 10)]);
  let booking = 0, checkout = 0;

  const upcoming = await prisma.reservation.findMany({ where: { status: 'CONFIRMED', startsAt: { gt: now, lte: new Date(now.getTime() + open * MIN) } }, include: { room: roomSel } });
  for (const r of upcoming) {
    if (r.createdAt.getTime() >= r.startsAt.getTime() - open * MIN) continue; // dibuat setelah jendela terbuka → tak perlu diingatkan
    if (await alreadySent(prisma, r.userId, 'BOOKING_REMINDER', r.id)) continue;
    await notifyUser(prisma, rt, r.userId, { type: 'BOOKING_REMINDER', title: 'Pemesanan segera dimulai', body: `Check-in ${label(r.room)} sudah dibuka. Mulai ${r.startsAt.toISOString()}.`, data: { reservationId: r.id, code: r.code } });
    booking++;
  }
  const ending = await prisma.reservation.findMany({ where: { status: 'CHECKED_IN', endsAt: { gt: now, lte: new Date(now.getTime() + before * MIN) } }, include: { room: roomSel } });
  for (const r of ending) {
    if (await alreadySent(prisma, r.userId, 'CHECKOUT_REMINDER', r.id)) continue;
    const left = Math.max(1, Math.ceil((r.endsAt.getTime() - now.getTime()) / MIN));
    await notifyUser(prisma, rt, r.userId, { type: 'CHECKOUT_REMINDER', title: 'Waktu hampir habis', body: `Waktu di ${label(r.room)} tersisa ±${left} menit. Jangan lupa check-out.`, data: { reservationId: r.id, code: r.code } });
    checkout++;
  }
  return { booking, checkout };
}
