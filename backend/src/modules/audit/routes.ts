import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors } from '../../lib/schemas.js';
import { AuditListDto, AuditQuery } from './schema.js';
import { AuditService } from './service.js';

/** Audit log — baca saja (hanya ADMIN). Penulisan lewat `lib/audit.ts` di tiap modul. */
const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new AuditService(app.prisma);
  app.get('/admin/audit-logs', {
    preHandler: [app.authenticate, app.requireRole('ADMIN')],
    schema: { security: [{ bearerAuth: [] }], tags: ['admin', 'audit'], summary: 'Daftar audit log (terbaru dulu; filter awalan aksi, admin, rentang tanggal WIB)', querystring: AuditQuery, response: { 200: AuditListDto, ...commonErrors } },
  }, async (req) => svc.list(req.query));
};
export default routes;
