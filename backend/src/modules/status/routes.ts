import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors } from '../../lib/schemas.js';
import { AdminStatusBody, AdminStatusResponse, IdParam, StatusBody, StatusGetResponse, StatusResponse } from './schema.js';
import { StatusService } from './service.js';

const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new StatusService(app.prisma, app.realtime);
  const sec = { security: [{ bearerAuth: [] }] };
  const guard = { preHandler: [app.authenticate] };
  const admin = { preHandler: [app.authenticate, app.requireRole('ADMIN')] };
  const actor = (req: { auth?: { id: string }; ip: string }) => ({ id: req.auth!.id, ip: req.ip });

  app.get('/rooms/:id/status', { ...guard, schema: { ...sec, tags: ['status'], summary: 'Status turunan saat ini (sumber, sejak, sampai)', params: IdParam, response: { 200: StatusGetResponse, ...commonErrors } } },
    async (req) => svc.get(req.params.id));
  app.post('/rooms/:id/status', { ...guard, schema: { ...sec, tags: ['status'], summary: 'Crowdsourcing: Saya Masuk / Saya Keluar / Confirm Occupied (berlaku TTL 30 mnt)', params: IdParam, body: StatusBody, response: { 200: StatusResponse, ...commonErrors } } },
    async (req) => svc.act(req.params.id, req.auth!.id, req.body.action));
  app.put('/admin/rooms/:id/status', { ...admin, schema: { ...sec, tags: ['admin'], summary: 'Override status oleh admin (prioritas tertinggi; opsional berbatas waktu)', params: IdParam, body: AdminStatusBody, response: { 200: AdminStatusResponse, ...commonErrors } } },
    async (req) => svc.adminSet(req.params.id, req.body, actor(req)));
  app.delete('/admin/rooms/:id/status', { ...admin, schema: { ...sec, tags: ['admin'], summary: 'Cabut override admin', params: IdParam, response: { 200: AdminStatusResponse, ...commonErrors } } },
    async (req) => svc.adminClear(req.params.id, actor(req)));
};
export default routes;
