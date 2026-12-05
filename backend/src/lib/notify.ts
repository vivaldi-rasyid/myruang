import type { NotificationType, Prisma, PrismaClient } from '@prisma/client';
import type { Realtime } from '../plugins/realtime.js';
import { sendPushToUser } from './push.js';
import { appNow } from './clock.js';

export interface NotifyInput { type: NotificationType; title: string; body: string; data?: Prisma.InputJsonValue }

/** FCM `data` hanya menerima string. */
const pushData = (d: unknown): Record<string, string> => Object.fromEntries(Object.entries((d ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]));

export const notificationDto = (n: { id: string; type: NotificationType; title: string; body: string; data: unknown; readAt: Date | null; createdAt: Date }) => ({
  id: n.id, type: n.type, title: n.title, body: n.body, data: (n.data ?? null) as Record<string, unknown> | null,
  readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString(),
});

/** Simpan notifikasi in-app (A-18) lalu dorong via Socket.IO. Kegagalan tidak boleh menggagalkan aksi utama. */
export async function notifyUser(db: PrismaClient, rt: Realtime, userId: string, n: NotifyInput) {
  try {
    const row = await db.notification.create({ data: { userId, type: n.type, title: n.title, body: n.body, data: n.data } });
    rt.pushNotification({ userId }, notificationDto(row));
    void sendPushToUser(db, userId, { title: n.title, body: n.body, data: pushData(n.data) });
  } catch { /* abaikan */ }
}

export async function notifyAdmins(db: PrismaClient, rt: Realtime, n: NotifyInput) {
  try {
    const admins = await db.user.findMany({ where: { role: 'ADMIN', isActive: true, deletedAt: null }, select: { id: true } });
    if (!admins.length) return;
    await db.notification.createMany({ data: admins.map((a) => ({ userId: a.id, type: n.type, title: n.title, body: n.body, data: n.data })) });
    for (const a of admins) void sendPushToUser(db, a.id, { title: n.title, body: n.body, data: pushData(n.data) });
    rt.pushNotification('admins', { type: n.type, title: n.title, body: n.body, data: n.data ?? null, createdAt: appNow().toISOString() });
  } catch { /* abaikan */ }
}
