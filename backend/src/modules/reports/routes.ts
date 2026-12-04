import multipart from '@fastify/multipart';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';
import { commonErrors, paginated } from '../../lib/schemas.js';
import { AdminReportDto, AnomalyDto, AnomalyQuery, CreateFields, DeleteResponse, IdParam, InvalidBody, MineQuery, ModerationQuery, ModerationResponse, ReportDto, ReviewResponse, ValidBody } from './schema.js';
import { ModerationService, ReportService } from './service.js';

const routes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart, { limits: { fileSize: Math.floor(config.UPLOAD_MAX_MB * 1024 * 1024), files: 1, fields: 6, parts: 8 } });
  const reports = new ReportService(app.prisma, app.realtime);
  const mod = new ModerationService(app.prisma, app.realtime);
  const sec = { security: [{ bearerAuth: [] }] };
  const guard = { preHandler: [app.authenticate] };
  const admin = { preHandler: [app.authenticate, app.requireRole('ADMIN')] };
  const actor = (req: { auth?: { id: string }; ip: string }) => ({ id: req.auth!.id, ip: req.ip });

  // ── Mahasiswa ──
  app.post('/reports', {
    ...guard,
    schema: { ...sec, tags: ['reports'], summary: 'Kirim laporan ketidaksesuaian (multipart/form-data: roomId, category, description?, claimedStatus?, photo?)', consumes: ['multipart/form-data'], response: { 201: ReportDto, ...commonErrors } },
  }, async (req, reply) => {
    if (!req.isMultipart()) throw new AppError(400, 'BAD_REQUEST', 'Gunakan multipart/form-data.');
    const raw: Record<string, string> = {};
    let photo: Buffer | null = null;
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        if (part.fieldname !== 'photo') { await part.toBuffer(); continue; }
        const buf = await part.toBuffer(); // melempar 413 bila melebihi batas
        if (buf.length > 0) photo = buf;
      } else if (typeof part.value === 'string') raw[part.fieldname] = part.value;
    }
    const parsed = CreateFields.safeParse(Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== '')));
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
    return reply.code(201).send(await reports.create(req.auth!.id, parsed.data, photo));
  });
  app.get('/reports/mine', { ...guard, schema: { ...sec, tags: ['reports'], summary: 'Laporan saya (opsional filter status)', querystring: MineQuery, response: { 200: paginated(ReportDto), ...commonErrors } } }, async (req) => reports.mine(req.auth!.id, req.query));
  app.get('/reports/:id', { ...guard, schema: { ...sec, tags: ['reports'], summary: 'Detail laporan saya', params: IdParam, response: { 200: ReportDto, ...commonErrors } } }, async (req) => reports.getOne(req.params.id, req.auth!.id));
  app.delete('/reports/:id', { ...guard, schema: { ...sec, tags: ['reports'], summary: 'Batalkan laporan saya (hanya yang masih menunggu)', params: IdParam, response: { 200: DeleteResponse, ...commonErrors } } }, async (req) => reports.cancel(req.params.id, req.auth!.id));

  // ── Admin: moderasi ──
  const asec = { ...sec, tags: ['admin'] };
  app.get('/admin/moderation', { ...admin, schema: { ...asec, summary: 'Antrean moderasi (tab pending/history, filter, cari) + hitungan tab', querystring: ModerationQuery, response: { 200: ModerationResponse, ...commonErrors } } }, async (req) => mod.list(req.query));
  app.get('/admin/reports/:id', { ...admin, schema: { ...asec, summary: 'Detail laporan (panel moderasi)', params: IdParam, response: { 200: AdminReportDto, ...commonErrors } } }, async (req) => mod.getOne(req.params.id));
  app.post('/admin/reports/:id/valid', { ...admin, schema: { ...asec, summary: 'Validasi laporan (catatan opsional; status-tidak-sesuai mengoreksi status ruangan; pelapor diberi notifikasi)', params: IdParam, body: ValidBody, response: { 200: ReviewResponse, ...commonErrors } } }, async (req) => mod.review(req.params.id, 'VALID', req.body.note, actor(req)));
  app.post('/admin/reports/:id/invalid', { ...admin, schema: { ...asec, summary: 'Tolak laporan (alasan wajib; dikirim ke pelapor)', params: IdParam, body: InvalidBody, response: { 200: ReviewResponse, ...commonErrors } } }, async (req) => mod.review(req.params.id, 'INVALID', req.body.reason, actor(req)));
  app.get('/admin/anomalies', { ...admin, schema: { ...asec, summary: 'Antrean anomali check-in (open/resolved)', querystring: AnomalyQuery, response: { 200: paginated(AnomalyDto), ...commonErrors } } }, async (req) => mod.anomalies(req.query));
  app.post('/admin/anomalies/:id/resolve', { ...admin, schema: { ...asec, summary: 'Tandai anomali selesai ditinjau', params: IdParam, response: { 200: DeleteResponse, ...commonErrors } } }, async (req) => mod.resolveAnomaly(req.params.id, actor(req)));
};
export default routes;
