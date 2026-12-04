import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { writeAudit } from '../../lib/audit.js';
import { commonErrors } from '../../lib/schemas.js';
import { CrowdsourcingDto, DashboardDto, ExportQuery, RangeQuery, UtilizationDto, UtilizationQuery } from './schema.js';
import { AnalyticsService } from './service.js';

/** FR-A04 — analytics pemanfaatan (hanya ADMIN). */
const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new AnalyticsService(app.prisma);
  const adm = { preHandler: [app.authenticate, app.requireRole('ADMIN')] };
  const sec = { security: [{ bearerAuth: [] }], tags: ['admin', 'analytics'] };

  app.get('/admin/dashboard', { ...adm, schema: { ...sec, summary: 'Ringkasan dashboard: status ruangan sekarang, sesi, antrean, 7 hari terakhir', response: { 200: DashboardDto, ...commonErrors } } }, async () => svc.dashboard());
  app.get('/admin/reports/utilization', { ...adm, schema: { ...sec, summary: 'Laporan pemanfaatan: KPI, per ruangan, per hari, heatmap jam×hari (WIB), tabel penggunaan (filter tanggal/gedung/ruangan)', querystring: UtilizationQuery, response: { 200: UtilizationDto, ...commonErrors } } }, async (req) => svc.utilization(req.query));
  app.get('/admin/reports/crowdsourcing', { ...adm, schema: { ...sec, summary: 'Laporan crowdsourcing: KPI laporan, kategori, per hari, ruangan terbanyak', querystring: RangeQuery, response: { 200: CrowdsourcingDto, ...commonErrors } } }, async (req) => svc.crowdsourcing(req.query));
  app.get('/admin/reports/utilization/export', { ...adm, schema: { ...sec, summary: 'Ekspor laporan pemanfaatan (xlsx 4 lembar / csv). Tercatat di audit log.', querystring: ExportQuery, produces: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'] } }, async (req, reply) => {
    const f = await svc.export(req.query);
    await writeAudit(app.prisma, { actorId: req.auth!.id, action: 'report.export', entityType: 'Report', after: { format: req.query.format, from: req.query.from ?? null, to: req.query.to ?? null, rows: f.rows }, ip: req.ip });
    return reply.header('content-type', f.contentType).header('content-disposition', `attachment; filename="${f.filename}"`).header('cache-control', 'no-store').send(f.body);
  });
};
export default routes;
