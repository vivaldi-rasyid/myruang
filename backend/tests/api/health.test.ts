import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildTestApp } from '../helpers/app.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildTestApp(); });
afterAll(async () => { await app.close(); });

describe('health', () => {
  it('GET /health → 200 + request id', async () => {
    const r = await app.inject('/health');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ status: 'ok', app: 'MyRuang API' });
    expect(r.headers['x-request-id']).toBeTruthy();
  });
  it('GET /health/ready → 200 saat DB hidup', async () => {
    const r = await app.inject('/health/ready');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ status: 'ready', db: 'up' });
  });
  it('CORS preflight mengizinkan PUT/PATCH/DELETE dari origin admin + mengekspos Content-Disposition (bug 8.1)', async () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const r = await app.inject({ method: 'OPTIONS', url: '/api/v1/admin/users/x', headers: { origin: 'http://localhost:5173', 'access-control-request-method': method } });
      expect(r.statusCode).toBe(204);
      expect(String(r.headers['access-control-allow-methods'])).toContain(method);
    }
    const g = await app.inject({ url: '/health', headers: { origin: 'http://localhost:5173' } });
    expect(String(g.headers['access-control-expose-headers'])).toContain('Content-Disposition');
  });
  it('GET /time → jam aplikasi (publik)', async () => {
    const r = await app.inject('/time');
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.demo).toBe(false);
    expect(Math.abs(new Date(b.now).getTime() - Date.now())).toBeLessThan(2000);
  });
  it('X-Request-Id aman dipakai ulang; yang berbahaya diganti', async () => {
    const ok = await app.inject({ url: '/health', headers: { 'x-request-id': 'abc-12345678' } });
    expect(ok.headers['x-request-id']).toBe('abc-12345678');
    const bad = await app.inject({ url: '/health', headers: { 'x-request-id': 'x y\nz' } });
    expect(bad.headers['x-request-id']).not.toBe('x y\nz');
  });
  it('CORP cross-origin agar foto /uploads tampil di admin web (bug 11 gladi perangkat)', async () => {
    const r = await app.inject('/health');
    expect(r.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });
  it('header keamanan helmet aktif', async () => {
    const r = await app.inject('/health');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('readiness saat DB mati', () => {
  it('→ 503 DB_UNAVAILABLE', async () => {
    const broken = { $queryRaw: async () => { throw new Error('down'); }, $disconnect: async () => {} } as never;
    const a = await buildTestApp({ prisma: broken });
    const r = await a.inject('/health/ready');
    expect(r.statusCode).toBe(503);
    expect(r.json().error.code).toBe('DB_UNAVAILABLE');
    await a.close();
  });
});
