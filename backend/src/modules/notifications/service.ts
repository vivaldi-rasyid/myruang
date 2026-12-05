import type { PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { notFound } from '../../lib/errors.js';
import { notificationDto } from '../../lib/notify.js';
import { pageMeta, skipTake } from '../../lib/schemas.js';
import type { ListQuery } from './schema.js';
import { appNow } from '../../lib/clock.js';

export class NotificationService {
  constructor(private readonly prisma: PrismaClient) {}
  private unread(userId: string) { return this.prisma.notification.count({ where: { userId, readAt: null } }); }

  async list(userId: string, q: z.infer<typeof ListQuery>) {
    const where = { userId, ...(q.unreadOnly && { readAt: null }) };
    const [rows, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], ...skipTake(q) }),
      this.prisma.notification.count({ where }), this.unread(userId),
    ]);
    return { data: rows.map(notificationDto), meta: pageMeta(q, total), unreadCount };
  }
  async unreadCount(userId: string) { return { unreadCount: await this.unread(userId) }; }

  async markRead(userId: string, id: string) {
    const n = await this.prisma.notification.findFirst({ where: { id, userId } });
    if (!n) throw notFound('Notifikasi');
    const row = n.readAt ? n : await this.prisma.notification.update({ where: { id }, data: { readAt: appNow() } });
    return notificationDto(row);
  }
  async markAllRead(userId: string) {
    const r = await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: appNow() } });
    return { updated: r.count, unreadCount: 0 };
  }

  /** Daftarkan token FCM (HW-2). Token milik akun lain dipindahkan ke pengguna ini (perangkat berganti akun). */
  async registerDevice(userId: string, token: string, platform: 'ANDROID' | 'IOS' | 'WEB') {
    await this.prisma.deviceToken.upsert({ where: { token }, update: { userId, platform }, create: { userId, token, platform } });
    return { registered: true };
  }
  async unregisterDevice(userId: string, token: string) {
    await this.prisma.deviceToken.deleteMany({ where: { userId, token } });
    return { registered: false };
  }
}
