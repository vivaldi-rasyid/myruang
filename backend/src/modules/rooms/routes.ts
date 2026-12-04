import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors, paginated } from '../../lib/schemas.js';
import { BuildingListDto, FacilityListDto, HistoryClearResponse, HistoryIdParam, HistoryListDto, IdParam, RoomCardDto, RoomDetailDto, RoomIdParam, RoomSearchQuery, SavedListQuery, SavedResponse } from './schema.js';
import { RoomService } from './service.js';

/** FR-U01 — pencarian & detail ruangan, saved rooms, riwayat pencarian (semua pengguna terautentikasi). */
const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new RoomService(app.prisma);
  const guard = { preHandler: [app.authenticate] };
  const sec = { security: [{ bearerAuth: [] }] };
  const uid = (req: { auth?: { id: string } }) => req.auth!.id;

  app.get('/rooms', { ...guard, schema: { ...sec, tags: ['rooms'], summary: 'Cari & filter ruangan (semua status; onlyAvailable=true untuk yang tersedia saja)', querystring: RoomSearchQuery, response: { 200: paginated(RoomCardDto), ...commonErrors } } },
    async (req) => svc.search(req.query, uid(req)));
  app.get('/rooms/:id', { ...guard, schema: { ...sec, tags: ['rooms'], summary: 'Detail ruangan: fasilitas, foto, status turunan, rentang sibuk 24 jam', params: IdParam, response: { 200: RoomDetailDto, ...commonErrors } } },
    async (req) => svc.getOne(req.params.id, uid(req)));
  app.get('/buildings', { ...guard, schema: { ...sec, tags: ['rooms'], summary: 'Daftar gedung (untuk filter)', response: { 200: BuildingListDto, ...commonErrors } } }, async () => svc.buildings());
  app.get('/facilities', { ...guard, schema: { ...sec, tags: ['rooms'], summary: 'Daftar fasilitas (untuk filter)', response: { 200: FacilityListDto, ...commonErrors } } }, async () => svc.facilities());

  app.get('/me/saved-rooms', { ...guard, schema: { ...sec, tags: ['me'], summary: 'Ruangan tersimpan (terbaru dulu)', querystring: SavedListQuery, response: { 200: paginated(RoomCardDto), ...commonErrors } } },
    async (req) => svc.listSaved(uid(req), req.query));
  app.put('/me/saved-rooms/:roomId', { ...guard, schema: { ...sec, tags: ['me'], summary: 'Simpan ruangan (idempoten)', params: RoomIdParam, response: { 200: SavedResponse, ...commonErrors } } },
    async (req) => svc.save(uid(req), req.params.roomId));
  app.delete('/me/saved-rooms/:roomId', { ...guard, schema: { ...sec, tags: ['me'], summary: 'Hapus dari tersimpan (idempoten)', params: RoomIdParam, response: { 200: SavedResponse, ...commonErrors } } },
    async (req) => svc.unsave(uid(req), req.params.roomId));

  app.get('/me/search-history', { ...guard, schema: { ...sec, tags: ['me'], summary: 'Riwayat pencarian (maks 20, terbaru dulu)', response: { 200: HistoryListDto, ...commonErrors } } },
    async (req) => svc.history(uid(req)));
  app.delete('/me/search-history', { ...guard, schema: { ...sec, tags: ['me'], summary: 'Hapus seluruh riwayat pencarian', response: { 200: HistoryClearResponse, ...commonErrors } } },
    async (req) => svc.clearHistory(uid(req)));
  app.delete('/me/search-history/:id', { ...guard, schema: { ...sec, tags: ['me'], summary: 'Hapus satu riwayat pencarian', params: HistoryIdParam, response: { 200: HistoryClearResponse, ...commonErrors } } },
    async (req) => svc.deleteHistoryItem(uid(req), req.params.id));
};
export default routes;
