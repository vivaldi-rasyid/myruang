import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors } from '../../lib/schemas.js';
import { IdParam, PredictionDto, PredictionQuery, RecoDto, RecoQuery } from './schema.js';
import { InsightsService } from './service.js';

/** FR-X01 prediksi & FR-X03 rekomendasi (heuristik statistik sederhana, A-11). */
const routes: FastifyPluginAsyncZod = async (app) => {
  const svc = new InsightsService(app.prisma);
  const base = { preHandler: [app.authenticate] };
  const sec = { security: [{ bearerAuth: [] }], tags: ['insights'] };
  app.get('/rooms/recommendations', { ...base, schema: { ...sec, summary: 'Rekomendasi ruangan untuk saya (skor + alasan)', querystring: RecoQuery, response: { 200: RecoDto, ...commonErrors } } }, async (req) => svc.recommendations(req.auth!.id, req.query));
  app.get('/rooms/:id/prediction', { ...base, schema: { ...sec, summary: 'Prediksi peluang terisi per jam pada tanggal tertentu (frekuensi historis 8 minggu)', params: IdParam, querystring: PredictionQuery, response: { 200: PredictionDto, ...commonErrors } } }, async (req) => svc.prediction(req.params.id, req.query));
};
export default routes;
