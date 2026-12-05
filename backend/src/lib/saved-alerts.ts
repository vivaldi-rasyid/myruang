import type { PrismaClient } from '@prisma/client';
import type { Realtime } from '../plugins/realtime.js';
import { notifyUser } from './notify.js';
import { appNow } from './clock.js';

const DEDUPE_MIN = 30;

/** Ruangan tersimpan kembali Available → beri tahu pengguna yang menyimpannya (maks 1× / 30 mnt per pengguna-ruangan). */
export async function notifySavedAvailable(prisma: PrismaClient, rt: Realtime, roomId: string, now = appNow()) {
  const room = await prisma.room.findFirst({ where: { id: roomId, deletedAt: null, isActive: true }, select: { number: true, building: { select: { code: true } } } });
  if (!room) return 0;
  const saved = await prisma.savedRoom.findMany({ where: { roomId, user: { isActive: true, deletedAt: null } }, select: { userId: true } });
  let n = 0;
  for (const s of saved) {
    const recent = await prisma.notification.findFirst({ where: { userId: s.userId, type: 'SAVED_ROOM_AVAILABLE', createdAt: { gt: new Date(now.getTime() - DEDUPE_MIN * 60_000) }, data: { path: ['roomId'], equals: roomId } }, select: { id: true } });
    if (recent) continue;
    await notifyUser(prisma, rt, s.userId, { type: 'SAVED_ROOM_AVAILABLE', title: 'Ruangan tersimpan tersedia', body: `${room.building.code} ${room.number} kini tersedia.`, data: { roomId } });
    n++;
  }
  return n;
}
