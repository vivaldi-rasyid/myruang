import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors } from '../../lib/schemas.js';
import { ActiveResponse, CheckInBody, CheckInResponse, CheckOutResponse, IdParam } from './schema.js';
import { CheckinService } from './service.js';

const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new CheckinService(app.prisma, app.realtime);
  const base = { preHandler: [app.authenticate] };
  const sec = { security: [{ bearerAuth: [] }], tags: ['checkins'] };
  app.post('/checkins', { ...base, schema: { ...sec, summary: 'Check-in via QR/manual: ke pemesanan sendiri (jendela terbuka 15 mnt sebelum mulai) atau walk-in', body: CheckInBody, response: { 201: CheckInResponse, ...commonErrors } } },
    async (req, reply) => reply.code(201).send(await svc.checkIn(req.auth!.id, req.body)));
  app.get('/checkins/active', { ...base, schema: { ...sec, summary: 'Sesi check-in aktif saya (+ sisa detik) atau null', response: { 200: ActiveResponse, ...commonErrors } } },
    async (req) => svc.active(req.auth!.id));
  app.post('/checkins/:id/checkout', { ...base, schema: { ...sec, summary: 'Check-out (ruangan langsung kembali tersedia)', params: IdParam, response: { 200: CheckOutResponse, ...commonErrors } } },
    async (req) => svc.checkOut(req.auth!.id, req.params.id));
};
export default routes;
