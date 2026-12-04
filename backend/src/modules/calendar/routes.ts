import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors } from '../../lib/schemas.js';
import { CalendarDto, CalendarListDto, CreateBody, DayQuery, DeleteResponse, IdParam, MappingBody, MonthDto, MonthQuery, ScheduleDto, SyncResponse, UpdateBody } from './schema.js';
import { CalendarAdminService, ScheduleService } from './service.js';

const routes: FastifyPluginAsyncZod = async (app) => {
  const admin = new CalendarAdminService(app.prisma, app.realtime);
  const sched = new ScheduleService(app.prisma);
  const sec = { security: [{ bearerAuth: [] }] };
  const guard = { preHandler: [app.authenticate] };
  const adm = { preHandler: [app.authenticate, app.requireRole('ADMIN')] };
  const asec = { ...sec, tags: ['admin', 'calendar'] };
  const actor = (req: { auth?: { id: string }; ip: string }) => ({ id: req.auth!.id, ip: req.ip });

  app.get('/schedule', { ...guard, schema: { ...sec, tags: ['calendar'], summary: 'Jadwal gabungan sehari (reservasi + kalender organisasi); `calendar.state=STALE` + warning bila sinkron gagal (fallback)', querystring: DayQuery, response: { 200: ScheduleDto, ...commonErrors } } }, async (req) => sched.day(req.auth!.id, req.query));
  app.get('/schedule/month', { ...guard, schema: { ...sec, tags: ['calendar'], summary: 'Jumlah acara per hari dalam sebulan (titik di kalender bulanan)', querystring: MonthQuery, response: { 200: MonthDto, ...commonErrors } } }, async (req) => sched.month(req.auth!.id, req.query.month));

  app.get('/admin/calendars', { ...adm, schema: { ...asec, summary: 'Daftar kalender terhubung + status sinkron + ruangan terpetakan', response: { 200: CalendarListDto, ...commonErrors } } }, async () => admin.list());
  app.get('/admin/calendars/:id', { ...adm, schema: { ...asec, summary: 'Detail kalender', params: IdParam, response: { 200: CalendarDto, ...commonErrors } } }, async (req) => admin.getOne(req.params.id));
  app.post('/admin/calendars', { ...adm, schema: { ...asec, summary: 'Hubungkan kalender (GOOGLE butuh refreshToken — disimpan terenkripsi; MOCK untuk demo)', body: CreateBody, response: { 201: CalendarDto, ...commonErrors } } }, async (req, reply) => reply.code(201).send(await admin.create(req.body, actor(req))));
  app.put('/admin/calendars/:id', { ...adm, schema: { ...asec, summary: 'Ubah nama/interval/aktif/kredensial', params: IdParam, body: UpdateBody, response: { 200: CalendarDto, ...commonErrors } } }, async (req) => admin.update(req.params.id, req.body, actor(req)));
  app.put('/admin/calendars/:id/mappings', { ...adm, schema: { ...asec, summary: 'Ganti seluruh pemetaan kalender → ruangan (A-17)', params: IdParam, body: MappingBody, response: { 200: CalendarDto, ...commonErrors } } }, async (req) => admin.setMappings(req.params.id, req.body, actor(req)));
  app.post('/admin/calendars/:id/sync', { ...adm, schema: { ...asec, summary: 'Sinkron sekarang (gagal ⇒ status FAILED, event lama dipertahankan)', params: IdParam, response: { 200: SyncResponse, ...commonErrors } } }, async (req) => admin.syncNow(req.params.id, actor(req)));
  app.delete('/admin/calendars/:id', { ...adm, schema: { ...asec, summary: 'Putuskan kalender (event tersinkron ikut dihapus)', params: IdParam, response: { 200: DeleteResponse, ...commonErrors } } }, async (req) => admin.remove(req.params.id, actor(req)));
};
export default routes;
