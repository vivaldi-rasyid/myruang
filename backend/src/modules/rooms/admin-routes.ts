import multipart from '@fastify/multipart';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';
import { commonErrors, paginated } from '../../lib/schemas.js';
import { AdminRoomCardDto, AdminRoomDto, AdminRoomListQuery, IdParam, ImageDeleteResponse, ImageDto, ImageParam, RoomCreateBody, RoomDeleteResponse, RoomUpdateBody } from './schema.js';
import { RoomAdminService } from './admin-service.js';

/** FR-A01 — manajemen ruangan (hanya ADMIN). */
const routes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart, { limits: { fileSize: Math.floor(config.UPLOAD_MAX_MB * 1024 * 1024), files: 1, fields: 0, parts: 2 } });
  const svc = new RoomAdminService(app.prisma);
  const guard = { preHandler: [app.authenticate, app.requireRole('ADMIN')] };
  const sec = { tags: ['admin'], security: [{ bearerAuth: [] }] };
  const actor = (req: { auth?: { id: string }; ip: string }) => ({ id: req.auth!.id, ip: req.ip });

  app.get('/admin/rooms', { ...guard, schema: { ...sec, summary: 'Daftar ruangan (termasuk nonaktif; cari, filter gedung/aktif, urut, halaman)', querystring: AdminRoomListQuery, response: { 200: paginated(AdminRoomCardDto), ...commonErrors } } },
    async (req) => {
      const r = await svc.list(req.query);
      return { ...r, data: r.data.map(({ building, ...c }) => ({ ...c, building: { id: building.id, name: building.name, code: building.code } })) };
    });
  app.get('/admin/rooms/:id', { ...guard, schema: { ...sec, summary: 'Detail ruangan (termasuk kode QR)', params: IdParam, response: { 200: AdminRoomDto, ...commonErrors } } },
    async (req) => svc.getOne(req.params.id));
  app.post('/admin/rooms', { ...guard, schema: { ...sec, summary: 'Tambah ruangan (kode QR dibuat otomatis)', body: RoomCreateBody, response: { 201: AdminRoomDto, ...commonErrors } } },
    async (req, reply) => reply.code(201).send(await svc.create(req.body, actor(req))));
  app.put('/admin/rooms/:id', { ...guard, schema: { ...sec, summary: 'Ubah ruangan (field parsial; `facilities` mengganti seluruh daftar)', params: IdParam, body: RoomUpdateBody, response: { 200: AdminRoomDto, ...commonErrors } } },
    async (req) => svc.update(req.params.id, req.body, actor(req)));
  app.delete('/admin/rooms/:id', { ...guard, schema: { ...sec, summary: 'Hapus ruangan (soft delete; booking mendatang dibatalkan; konfirmasi = klien)', params: IdParam, response: { 200: RoomDeleteResponse, ...commonErrors } } },
    async (req) => svc.remove(req.params.id, actor(req)));

  app.post('/admin/rooms/:id/images', {
    ...guard,
    schema: { ...sec, summary: 'Unggah foto ruangan (multipart/form-data, satu bagian `file`; JPG/PNG/WebP, maks UPLOAD_MAX_MB, maks 10 foto)', consumes: ['multipart/form-data'], params: IdParam, response: { 201: ImageDto, ...commonErrors } },
  }, async (req, reply) => {
    if (!req.isMultipart()) throw new AppError(400, 'INVALID_IMAGE', 'Gunakan multipart/form-data dengan bagian "file".');
    const part = await req.file();
    if (!part) throw new AppError(400, 'INVALID_IMAGE', 'File foto tidak ditemukan.');
    const buf = await part.toBuffer(); // melempar 413 bila melebihi batas
    return reply.code(201).send(await svc.addImage(req.params.id, buf, actor(req)));
  });
  app.delete('/admin/rooms/:id/images/:imageId', { ...guard, schema: { ...sec, summary: 'Hapus foto ruangan (file ikut dihapus dari disk)', params: ImageParam, response: { 200: ImageDeleteResponse, ...commonErrors } } },
    async (req) => svc.removeImage(req.params.id, req.params.imageId, actor(req)));
};
export default routes;
