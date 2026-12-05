import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { config } from '../../config.js';
import { unavailable } from '../../lib/errors.js';
import { ErrorResponse } from '../../lib/schemas.js';
import { appNow, isDemoClock } from '../../lib/clock.js';

const routes: FastifyPluginAsyncZod = async (app) => {
  app.get('/health', {
    schema: {
      tags: ['health'], summary: 'Liveness — proses API hidup',
      response: { 200: z.object({ status: z.literal('ok'), app: z.string(), version: z.string(), uptimeSeconds: z.number() }) },
    },
  }, async () => ({ status: 'ok' as const, app: 'MyRuang API', version: config.version, uptimeSeconds: Math.round(process.uptime()) }));

  // Jam aplikasi (dikunci ke tanggal demo bila DEMO_NOW) — klien mobile/admin memakainya sebagai "sekarang".
  app.get('/time', {
    schema: {
      tags: ['health'], summary: 'Jam aplikasi (UTC); demo=true bila dikunci ke tanggal demo',
      response: { 200: z.object({ now: z.string(), demo: z.boolean() }) },
    },
  }, async () => ({ now: appNow().toISOString(), demo: isDemoClock }));

  app.get('/health/ready', {
    schema: {
      tags: ['health'], summary: 'Readiness — API + database siap melayani',
      response: { 200: z.object({ status: z.literal('ready'), db: z.literal('up') }), 503: ErrorResponse },
    },
  }, async () => {
    try {
      await app.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw unavailable('DB_UNAVAILABLE', 'Basis data tidak dapat dihubungi.');
    }
    return { status: 'ready' as const, db: 'up' as const };
  });
};
export default routes;
