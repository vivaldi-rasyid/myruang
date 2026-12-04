import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors } from '../../lib/schemas.js';
import { DeviceBody, DeviceResponse, DeviceTokenParam, IdParam, ListQuery, ListResponse, NotificationDto, ReadAllResponse, UnreadResponse } from './schema.js';
import { NotificationService } from './service.js';

/** Notifikasi in-app (A-18): mahasiswa & admin. Dorongan realtime: event Socket.IO `notification:new`. */
const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new NotificationService(app.prisma);
  const base = { preHandler: [app.authenticate], };
  const sec = { security: [{ bearerAuth: [] }], tags: ['notifications'] };
  app.get('/notifications', { ...base, schema: { ...sec, summary: 'Daftar notifikasi saya (+ jumlah belum dibaca)', querystring: ListQuery, response: { 200: ListResponse, ...commonErrors } } }, async (req) => svc.list(req.auth!.id, req.query));
  app.get('/notifications/unread-count', { ...base, schema: { ...sec, summary: 'Jumlah belum dibaca (badge)', response: { 200: UnreadResponse, ...commonErrors } } }, async (req) => svc.unreadCount(req.auth!.id));
  app.post('/notifications/read-all', { ...base, schema: { ...sec, summary: 'Tandai semua dibaca', response: { 200: ReadAllResponse, ...commonErrors } } }, async (req) => svc.markAllRead(req.auth!.id));
  app.post('/notifications/:id/read', { ...base, schema: { ...sec, summary: 'Tandai satu dibaca (idempoten)', params: IdParam, response: { 200: NotificationDto, ...commonErrors } } }, async (req) => svc.markRead(req.auth!.id, req.params.id));
  app.put('/me/devices', { ...base, schema: { ...sec, summary: 'Daftarkan token FCM perangkat (idempoten)', body: DeviceBody, response: { 200: DeviceResponse, ...commonErrors } } }, async (req) => svc.registerDevice(req.auth!.id, req.body.token, req.body.platform));
  app.delete('/me/devices/:token', { ...base, schema: { ...sec, summary: 'Cabut token FCM (saat logout)', params: DeviceTokenParam, response: { 200: DeviceResponse, ...commonErrors } } }, async (req) => svc.unregisterDevice(req.auth!.id, req.params.token));
};
export default routes;
