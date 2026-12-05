import type { PrismaClient } from '@prisma/client';
import type { Realtime } from '../plugins/realtime.js';
import { notifyUser } from './notify.js';
import { appNow } from './clock.js';

/**
 * Pekerjaan berkala (dijalankan server.ts tiap menit; fungsi murni agar bisa dites):
 *  - check-in yang lewat waktu → COMPLETED + auto_checked_out (checked_out_at = ends_at)
 *  - booking CONFIRMED yang lewat tanpa check-in → NO_SHOW
 *  - siarkan status ruangan yang batas waktunya (mulai/selesai reservasi) baru lewat
 * Notifikasi in-app AUTO_CHECKOUT dikirim di sini; reminder 10 mnt + push FCM = Unit 5E.
 */
export async function sweep(prisma: PrismaClient, rt: Realtime, now = appNow(), windowMs = 65_000) {
  const auto = await prisma.$queryRaw<{ room_id: string; user_id: string; code: string }[]>`UPDATE reservations SET status = 'COMPLETED'::"ReservationStatus", auto_checked_out = true, checked_out_at = ends_at, updated_at = now() WHERE status = 'CHECKED_IN'::"ReservationStatus" AND ends_at <= ${now} RETURNING room_id::text, user_id::text, code`;
  const noShow = await prisma.$queryRaw<{ room_id: string }[]>`UPDATE reservations SET status = 'NO_SHOW'::"ReservationStatus", updated_at = now() WHERE status = 'CONFIRMED'::"ReservationStatus" AND ends_at <= ${now} RETURNING room_id::text`;
  const since = new Date(now.getTime() - windowMs);
  const edges = await prisma.reservation.findMany({
    where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] }, OR: [{ startsAt: { gt: since, lte: now } }, { endsAt: { gt: since, lte: now } }] },
    select: { roomId: true },
  });
  const rooms = new Set([...auto, ...noShow].map((r) => r.room_id).concat(edges.map((e) => e.roomId)));
  for (const id of rooms) await rt.roomChanged(id);
  for (const a of auto) await notifyUser(prisma, rt, a.user_id, { type: 'AUTO_CHECKOUT', title: 'Check-out otomatis', body: `Waktu pemakaian ${a.code} habis, Anda di-check-out otomatis.`, data: { code: a.code } });
  return { autoCheckedOut: auto.length, noShow: noShow.length, broadcast: rooms.size };
}
