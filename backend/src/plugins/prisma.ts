import fp from 'fastify-plugin';
import type { PrismaClient } from '@prisma/client';
import { createPrisma } from '../lib/db.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

/** Satu PrismaClient per app; ditutup saat app.close(). Bisa disuntik untuk tes. */
export default fp<{ prisma?: PrismaClient }>(async (app, opts) => {
  const prisma = opts.prisma ?? createPrisma();
  app.decorate('prisma', prisma);
  app.addHook('onClose', async () => {
    await prisma.$disconnect();
  });
}, { name: 'prisma' });
