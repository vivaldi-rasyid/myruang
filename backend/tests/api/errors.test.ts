import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { buildTestApp } from '../helpers/app.js';
import { AppError, notFound } from '../../src/lib/errors.js';
import { PaginationQuery, skipTake } from '../../src/lib/schemas.js';

const T = Date.now().toString(36);
let app: FastifyInstance;
let buildingId: string, roomId: string, userId: string;

beforeAll(async () => {
  app = await buildTestApp({}, (a) => {
    const r = a.withTypeProvider<ZodTypeProvider>();
    r.post('/t/validate', { schema: { body: z.object({ email: z.email(), capacity: z.number().int().positive() }) } }, async () => ({ ok: true }));
    r.get('/t/page', { schema: { querystring: PaginationQuery } }, async (req) => skipTake(req.query));
    a.get('/t/app-error', async () => { throw notFound('Ruangan'); });
    a.get('/t/conflict', async () => { throw new AppError(409, 'SLOT_TAKEN', 'Slot sudah dipesan', [{ path: 'startsAt', message: 'bentrok' }]); });
    a.get('/t/boom', async () => { throw new Error('rahasia internal'); });
    a.get('/t/overlap', async () => {
      const s = new Date(Date.UTC(2032, 0, 5, 1)), e = new Date(Date.UTC(2032, 0, 5, 3));
      await a.prisma.reservation.create({ data: { code: `E-${T}-1`, roomId, userId, startsAt: s, endsAt: e } });
      await a.prisma.reservation.create({ data: { code: `E-${T}-2`, roomId, userId, startsAt: new Date(s.getTime() + 3600_000), endsAt: e } });
      return {};
    });
    a.get('/t/dup-room', async () => a.prisma.room.create({ data: { buildingId, number: 'Z1', floor: 1, capacity: 5, qrCode: `qr-e2-${T}` } }));
    a.get('/t/bad-capacity', async () => a.prisma.room.create({ data: { buildingId, number: 'Z2', floor: 1, capacity: 0, qrCode: `qr-e3-${T}` } }));
  });
  const b = await app.prisma.building.create({ data: { name: `EB-${T}`, code: `EB${T}` } });
  buildingId = b.id;
  userId = (await app.prisma.user.create({ data: { name: 'E', email: `e-${T}@student.telkomuniversity.ac.id`, passwordHash: 'x' } })).id;
  roomId = (await app.prisma.room.create({ data: { buildingId, number: 'Z1', floor: 1, capacity: 5, qrCode: `qr-e1-${T}` } })).id;
});
afterAll(async () => {
  await app.prisma.reservation.deleteMany({ where: { roomId } });
  await app.prisma.room.deleteMany({ where: { buildingId } });
  await app.prisma.building.delete({ where: { id: buildingId } });
  await app.prisma.user.delete({ where: { id: userId } });
  await app.close();
});

describe('format error seragam', () => {
  it('validasi Zod → 400 VALIDATION_ERROR dengan details per field', async () => {
    const r = await app.inject({ method: 'POST', url: '/t/validate', payload: { email: 'bukan-email', capacity: 0 } });
    expect(r.statusCode).toBe(400);
    const { error } = r.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.requestId).toBe(r.headers['x-request-id']);
    expect(error.details.map((d: { path: string }) => d.path).sort()).toEqual(['capacity', 'email']);
  });
  it('JSON rusak → 400 BAD_REQUEST', async () => {
    const r = await app.inject({ method: 'POST', url: '/t/validate', headers: { 'content-type': 'application/json' }, payload: '{bad' });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe('BAD_REQUEST');
  });
  it('rute tak dikenal → 404 ROUTE_NOT_FOUND', async () => {
    const r = await app.inject('/tidak/ada');
    expect(r.statusCode).toBe(404);
    expect(r.json().error.code).toBe('ROUTE_NOT_FOUND');
  });
  it('AppError dipetakan apa adanya', async () => {
    const a = await app.inject('/t/app-error');
    expect(a.statusCode).toBe(404);
    expect(a.json().error).toMatchObject({ code: 'NOT_FOUND', message: 'Ruangan tidak ditemukan.' });
    const c = await app.inject('/t/conflict');
    expect(c.statusCode).toBe(409);
    expect(c.json().error.details).toEqual([{ path: 'startsAt', message: 'bentrok' }]);
  });
  it('error tak terduga → 500 generik, tanpa membocorkan pesan internal', async () => {
    const r = await app.inject('/t/boom');
    expect(r.statusCode).toBe(500);
    expect(r.json().error.code).toBe('INTERNAL_ERROR');
    expect(r.body).not.toContain('rahasia internal');
  });
});

describe('pemetaan error database (constraint Unit 4.1)', () => {
  it('reservasi bentrok → 409 SLOT_TAKEN', async () => {
    const r = await app.inject('/t/overlap');
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('SLOT_TAKEN');
  });
  it('nomor ruangan ganda → 409 ALREADY_EXISTS', async () => {
    const r = await app.inject('/t/dup-room');
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('ALREADY_EXISTS');
  });
  it('kapasitas 0 → 422 CONSTRAINT_VIOLATION', async () => {
    const r = await app.inject('/t/bad-capacity');
    expect(r.statusCode).toBe(422);
    expect(r.json().error.code).toBe('CONSTRAINT_VIOLATION');
  });
});

describe('pagination helper', () => {
  it('default & coerce & batas', async () => {
    expect((await app.inject('/t/page')).json()).toEqual({ skip: 0, take: 20 });
    expect((await app.inject('/t/page?page=3&pageSize=10')).json()).toEqual({ skip: 20, take: 10 });
    expect((await app.inject('/t/page?pageSize=500')).statusCode).toBe(400);
  });
});
