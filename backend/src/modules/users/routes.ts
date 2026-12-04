import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors, paginated } from '../../lib/schemas.js';
import { ActiveBody, ActiveResponse, CreateBody, CreateResponse, DeleteResponse, IdParam, ListQuery, ResetResponse, UpdateBody, UserDto } from './schema.js';
import { UserAdminService } from './service.js';

/** FR-A03 — manajemen akun (hanya ADMIN). */
const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new UserAdminService(app.prisma);
  const guard = { preHandler: [app.authenticate, app.requireRole('ADMIN')] };
  const sec = { tags: ['admin'], security: [{ bearerAuth: [] }] };
  const actor = (req: { auth?: { id: string }; ip: string }) => ({ id: req.auth!.id, ip: req.ip });

  app.get('/admin/users', { ...guard, schema: { ...sec, summary: 'Daftar akun (filter, cari, urut, halaman)', querystring: ListQuery, response: { 200: paginated(UserDto), ...commonErrors } } },
    async (req) => svc.list(req.query));
  app.get('/admin/users/:id', { ...guard, schema: { ...sec, summary: 'Detail akun', params: IdParam, response: { 200: UserDto, ...commonErrors } } },
    async (req) => svc.getOne(req.params.id));
  app.post('/admin/users', { ...guard, schema: { ...sec, summary: 'Tambah akun (sandi kosong = dibuat otomatis, ditampilkan sekali)', body: CreateBody, response: { 201: CreateResponse, ...commonErrors } } },
    async (req, reply) => reply.code(201).send(await svc.create(req.body, actor(req))));
  app.put('/admin/users/:id', { ...guard, schema: { ...sec, summary: 'Ubah nama / NIM-NIP / peran (email tidak dapat diubah)', params: IdParam, body: UpdateBody, response: { 200: UserDto, ...commonErrors } } },
    async (req) => svc.update(req.params.id, req.body, actor(req)));
  app.patch('/admin/users/:id/active', { ...guard, schema: { ...sec, summary: 'Aktifkan / nonaktifkan (nonaktif: sesi dicabut, booking mendatang dibatalkan)', params: IdParam, body: ActiveBody, response: { 200: ActiveResponse, ...commonErrors } } },
    async (req) => svc.setActive(req.params.id, req.body, actor(req)));
  app.post('/admin/users/:id/reset-password', { ...guard, schema: { ...sec, summary: 'Reset kata sandi → sandi sementara (ditampilkan sekali)', params: IdParam, response: { 200: ResetResponse, ...commonErrors } } },
    async (req) => svc.resetPassword(req.params.id, actor(req)));
  app.delete('/admin/users/:id', { ...guard, schema: { ...sec, summary: 'Hapus akun (soft delete + audit)', params: IdParam, response: { 200: DeleteResponse, ...commonErrors } } },
    async (req) => svc.remove(req.params.id, actor(req)));
};
export default routes;
