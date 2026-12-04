import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { Prisma } from '@prisma/client';
import { buildTestApp } from '../helpers/app.js';

// Unit 9.1 — pemetaan error plugin `error-handler` yang belum tercakup di errors.test.ts.
let app: FastifyInstance;
const prismaErr = (code: string) => new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: 'test' });

beforeAll(async () => {
  app = await buildTestApp({}, (a) => {
    a.get('/t/p2025', async () => { throw prismaErr('P2025'); });
    a.get('/t/p2003', async () => { throw prismaErr('P2003'); });
    a.get('/t/p2002', async () => { throw prismaErr('P2002'); });
    a.get('/t/p9999', async () => { throw prismaErr('P9999'); });
    a.get('/t/append-only', async () => { throw new Error('audit_logs is append-only'); });
    a.get('/t/check', async () => { throw new Error('new row violates check constraint "rooms_capacity_check"'); });
    a.get('/t/413', async () => { throw Object.assign(new Error('too big'), { statusCode: 413 }); });
    a.get('/t/404', async () => { throw Object.assign(new Error('nf'), { statusCode: 404 }); });
    a.get('/t/418', async () => { throw Object.assign(new Error('teapot'), { statusCode: 418 }); });
    a.withTypeProvider<ZodTypeProvider>().get('/t/bad-response', { schema: { response: { 200: z.object({ a: z.string() }) } } }, async () => ({ a: 123 }) as never);
  });
});
afterAll(async () => { await app.close(); });

const body = async (url: string) => { const r = await app.inject(url); return { s: r.statusCode, e: r.json().error }; };

describe('error-handler: pemetaan galat DB & HTTP', () => {
  it.each([
    ['/t/p2002', 409, 'ALREADY_EXISTS'],
    ['/t/p2025', 404, 'NOT_FOUND'],
    ['/t/p2003', 409, 'IN_USE'],
    ['/t/append-only', 409, 'IMMUTABLE'],
    ['/t/check', 422, 'CONSTRAINT_VIOLATION'],
    ['/t/413', 413, 'BAD_REQUEST'],
    ['/t/404', 404, 'NOT_FOUND'],
    ['/t/418', 418, 'BAD_REQUEST'],
  ])('%s → %i %s', async (url, status, code) => {
    const { s, e } = await body(url);
    expect(s).toBe(status);
    expect(e.code).toBe(code);
    expect(e.requestId).toBeTruthy();
  });

  it('413 memakai pesan ukuran data', async () => {
    expect((await body('/t/413')).e.message).toBe('Ukuran data terlalu besar.');
  });
  it('kode Prisma tak dikenal & respons gagal-serialisasi → 500 generik tanpa bocor detail', async () => {
    for (const url of ['/t/p9999', '/t/bad-response']) {
      const { s, e } = await body(url);
      expect(s).toBe(500);
      expect(e.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(e)).not.toMatch(/P9999|a: 123|ZodError/);
    }
  });
  it('detail constraint menyebut nama constraint, bukan SQL mentah', async () => {
    const { e } = await body('/t/check');
    expect(e.details[0].message).toBe('rooms_capacity_check');
  });
});
