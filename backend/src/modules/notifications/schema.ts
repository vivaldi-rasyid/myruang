import { z } from 'zod';
import { PaginationQuery } from '../../lib/schemas.js';

export const NotificationDto = z.object({
  id: z.uuid(),
  type: z.enum(['BOOKING_REMINDER', 'CHECKOUT_REMINDER', 'AUTO_CHECKOUT', 'REPORT_VALIDATED', 'REPORT_REJECTED', 'SAVED_ROOM_AVAILABLE', 'ADMIN_ALERT', 'SYSTEM']),
  title: z.string(), body: z.string(), data: z.record(z.string(), z.unknown()).nullable(),
  readAt: z.iso.datetime().nullable(), createdAt: z.iso.datetime(),
});
export const ListQuery = PaginationQuery.extend({ unreadOnly: z.enum(['true', 'false']).default('false').transform((v) => v === 'true') });
export const ListResponse = z.object({
  data: z.array(NotificationDto),
  meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number(), totalPages: z.number() }),
  unreadCount: z.number().int(),
});
export const IdParam = z.object({ id: z.uuid() });
export const UnreadResponse = z.object({ unreadCount: z.number().int() });
export const ReadAllResponse = z.object({ updated: z.number().int(), unreadCount: z.number().int() });

export const DeviceBody = z.object({ token: z.string().trim().min(20).max(4096).describe('token FCM perangkat'), platform: z.enum(['ANDROID', 'IOS', 'WEB']) });
export const DeviceTokenParam = z.object({ token: z.string().min(20).max(4096) });
export const DeviceResponse = z.object({ registered: z.boolean() });
