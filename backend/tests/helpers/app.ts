import type { FastifyInstance } from 'fastify';
import { buildApp, type BuildOptions } from '../../src/app.js';

/** Bangun app untuk tes; panggil app.close() di afterAll. Pakai app.inject() (tanpa port). */
export async function buildTestApp(opts: BuildOptions = {}, extra?: (app: FastifyInstance) => void | Promise<void>) {
  const app = await buildApp({ logger: false, ...opts });
  if (extra) await app.register(async (scoped) => { await extra(scoped); }); // rute khusus tes
  await app.ready();
  return app;
}
