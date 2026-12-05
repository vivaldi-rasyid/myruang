import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import type { PrismaClient } from '@prisma/client';
import rateLimit from '@fastify/rate-limit';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { config } from './config.js';
import prismaPlugin from './plugins/prisma.js';
import errorHandler from './plugins/error-handler.js';
import authPlugin from './plugins/auth.js';
import realtimePlugin from './plugins/realtime.js';
import fastifyStatic from '@fastify/static';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { AppError } from './lib/errors.js';
import swaggerPlugin from './plugins/swagger.js';
import { registerModules } from './modules/index.js';

export interface BuildOptions {
  prisma?: PrismaClient;
  logger?: boolean;
  /** batas percobaan login per IP+email per menit */
  loginRateMax?: number;
}

const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

export async function buildApp(opts: BuildOptions = {}) {
  const logEnabled = opts.logger ?? config.NODE_ENV !== 'test';
  const app = Fastify({
    logger: logEnabled
      ? {
          level: config.LOG_LEVEL,
          redact: ['req.headers.authorization', 'req.headers.cookie', 'body.password', 'body.refreshToken'],
          ...(config.NODE_ENV === 'development' ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } } : {}),
        }
      : false,
    // ID permintaan: pakai X-Request-Id klien bila aman, jika tidak buat baru (korelasi log ↔ respons error)
    genReqId: (req) => {
      const h = req.headers['x-request-id'];
      return typeof h === 'string' && SAFE_ID.test(h) ? h : randomUUID();
    },
    bodyLimit: 1_048_576,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id);
  });

  // CORP bawaan Helmet = same-origin → foto /uploads (port API) diblokir saat ditampilkan di admin web (origin lain). CORS tetap membatasi fetch/XHR.
  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "cross-origin" } });
  // Default @fastify/cors hanya GET,HEAD,POST → preflight PUT/PATCH/DELETE dari admin web gagal di browser.
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['Content-Disposition'],
  });
  await app.register(prismaPlugin, { prisma: opts.prisma });
  await app.register(errorHandler);
  await app.register(rateLimit, {
    global: false,
    hook: 'preHandler', // setelah body di-parse (kunci memakai email)
    errorResponseBuilder: () => new AppError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan. Coba lagi sebentar lagi.'),
  });
  await app.register(authPlugin);
  await app.register(realtimePlugin);
  // Foto ruangan: file statis publik (nama UUID acak; tidak ada listing direktori)
  mkdirSync(config.uploadDir, { recursive: true });
  await app.register(fastifyStatic, { root: config.uploadDir, prefix: '/uploads/', index: false, list: false, decorateReply: false, cacheControl: true, maxAge: '1h' });
  // Web Flutter (mahasiswa + admin) disajikan dari origin yang sama dengan API → tanpa CORS; hanya bila sudah di-build.
  if (process.env.NODE_ENV !== 'test' && existsSync(path.join(config.webDir, 'index.html'))) {
    await app.register(fastifyStatic, { root: config.webDir, prefix: '/', index: ['index.html'], list: false, decorateReply: false, wildcard: true, cacheControl: true, maxAge: 0 });
  }
  await app.register(swaggerPlugin);
  await app.register(registerModules, { loginRateMax: opts.loginRateMax ?? 10 });
  return app;
}
