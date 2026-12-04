import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildTestApp } from '../helpers/app.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildTestApp(); });
afterAll(async () => { await app.close(); });

describe('OpenAPI', () => {
  it('/docs/json memuat kontrak dari skema Zod', async () => {
    const r = await app.inject('/docs/json');
    expect(r.statusCode).toBe(200);
    const doc = r.json();
    expect(doc.openapi).toMatch(/^3\./);
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/health', '/health/ready']));
    expect(doc.paths['/health/ready'].get.responses['503']).toBeTruthy();
    expect(doc.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
  });
  it('Swagger UI tersedia di /docs', async () => {
    const r = await app.inject('/docs');
    expect([200, 302]).toContain(r.statusCode);
  });
});
