import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors, paginated } from '../../lib/schemas.js';
import { AdminCancelBody, AdminListQuery, AvailabilityDto, AvailabilityQuery, CancelResponse, CreateBody, IdParam, MineQuery, ReservationDto } from './schema.js';
import { ReservationService } from './service.js';

/** Booking (A-2): auto-confirm bila tidak bentrok; admin dapat override (batalkan). */
const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new ReservationService(app.prisma, app.realtime);
  const sec = { security: [{ bearerAuth: [] }] };
  const guard = { preHandler: [app.authenticate] };
  const admin = { preHandler: [app.authenticate, app.requireRole('ADMIN')] };
  const viewer = (req: { auth?: { id: string; role: 'STUDENT' | 'ADMIN' } }) => req.auth!;

  app.post('/reservations', { ...guard, schema: { ...sec, tags: ['reservations'], summary: 'Buat pemesanan (langsung CONFIRMED bila slot kosong; 409 SLOT_TAKEN bila bentrok)', body: CreateBody, response: { 201: ReservationDto, ...commonErrors } } },
    async (req, reply) => reply.code(201).send(await svc.create(req.auth!.id, req.body)));
  app.get('/reservations/mine', { ...guard, schema: { ...sec, tags: ['reservations'], summary: 'Pemesanan saya per tab: upcoming / active / history', querystring: MineQuery, response: { 200: paginated(ReservationDto), ...commonErrors } } },
    async (req) => svc.mine(req.auth!.id, req.query));
  app.get('/reservations/:id', { ...guard, schema: { ...sec, tags: ['reservations'], summary: 'Detail pemesanan (pemilik atau admin)', params: IdParam, response: { 200: ReservationDto, ...commonErrors } } },
    async (req) => svc.getOne(req.params.id, viewer(req)));
  app.post('/reservations/:id/cancel', { ...guard, schema: { ...sec, tags: ['reservations'], summary: 'Batalkan pemesanan sendiri (belum check-in)', params: IdParam, response: { 200: CancelResponse, ...commonErrors } } },
    async (req) => svc.cancel(req.params.id, viewer(req), req.ip));
  app.get('/rooms/:id/availability', { ...guard, schema: { ...sec, tags: ['reservations'], summary: 'Slot sibuk ruangan pada tanggal tertentu (WIB) — untuk layar Booking', params: IdParam, querystring: AvailabilityQuery, response: { 200: AvailabilityDto, ...commonErrors } } },
    async (req) => svc.availability(req.params.id, req.query.date));

  const adminSec = { ...sec, tags: ['admin'] };
  app.get('/admin/reservations', { ...admin, schema: { ...adminSec, summary: 'Daftar pemesanan semua pengguna (filter ruangan/pengguna/status/rentang)', querystring: AdminListQuery, response: { 200: paginated(ReservationDto), ...commonErrors } } },
    async (req) => svc.adminList(req.query));
  app.post('/admin/reservations/:id/cancel', { ...admin, schema: { ...adminSec, summary: 'Admin membatalkan pemesanan (override, masuk audit log)', params: IdParam, body: AdminCancelBody, response: { 200: CancelResponse, ...commonErrors } } },
    async (req) => svc.cancel(req.params.id, req.auth!, req.ip, req.body.reason));
};
export default routes;
