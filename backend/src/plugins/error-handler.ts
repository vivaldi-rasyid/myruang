import fp from 'fastify-plugin';
import type { FastifyError } from 'fastify';
import { Prisma } from '@prisma/client';
import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from 'fastify-type-provider-zod';
import { AppError } from '../lib/errors.js';

interface Mapped {
  status: number;
  code: string;
  message: string;
  details?: { path: string; message: string }[];
}

const SERVER_ERROR: Mapped = { status: 500, code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server.' };

/** Terjemahkan error DB (Prisma/constraint Postgres dari Unit 4.1) ke respons klien yang bermakna. */
function mapDbError(err: unknown): Mapped | null {
  const msg = err instanceof Error ? err.message : '';
  if (msg.includes('reservations_no_overlap')) {
    return { status: 409, code: 'SLOT_TAKEN', message: 'Slot waktu ini sudah dipesan. Pilih waktu lain.' };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002':
        return { status: 409, code: 'ALREADY_EXISTS', message: 'Data dengan nilai tersebut sudah ada.' };
      case 'P2025':
        return { status: 404, code: 'NOT_FOUND', message: 'Data tidak ditemukan.' };
      case 'P2003':
        return { status: 409, code: 'IN_USE', message: 'Data masih dipakai data lain sehingga tidak bisa diubah/dihapus.' };
    }
  }
  const check = msg.match(/violates check constraint "([^"]+)"/) ?? msg.match(/\b(rooms_|reservations_|users_|reports_|room_|calendar_)[a-z_]+/);
  if (check) {
    return { status: 422, code: 'CONSTRAINT_VIOLATION', message: 'Data melanggar aturan basis data.', details: [{ path: '', message: check[1] ?? check[0] }] };
  }
  if (msg.includes('append-only')) {
    return { status: 409, code: 'IMMUTABLE', message: 'Catatan audit tidak dapat diubah atau dihapus.' };
  }
  return null;
}

export default fp(async (app) => {
  app.setNotFoundHandler((req, reply) => {
    reply.status(404).send({ error: { code: 'ROUTE_NOT_FOUND', message: `Endpoint ${req.method} ${req.url.split('?')[0]} tidak ada.`, requestId: req.id } });
  });

  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    let m: Mapped;
    if (err instanceof AppError) {
      m = { status: err.statusCode, code: err.code, message: err.message, details: err.details as Mapped['details'] };
    } else if (hasZodFastifySchemaValidationErrors(err)) {
      m = {
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Data yang dikirim tidak valid.',
        details: err.validation.map((v) => ({ path: v.instancePath.replace(/^\//, '').replace(/\//g, '.'), message: v.message ?? 'Tidak valid' })),
      };
    } else if (isResponseSerializationError(err)) {
      m = SERVER_ERROR;
    } else {
      const db = mapDbError(err);
      const status = (err as FastifyError).statusCode;
      if (db) m = db;
      else if (status && status >= 400 && status < 500) m = { status, code: status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', message: status === 413 ? 'Ukuran data terlalu besar.' : 'Permintaan tidak valid.' };
      else m = SERVER_ERROR;
    }
    if (m.status >= 500) req.log.error({ err }, 'unhandled error');
    else req.log.info({ code: m.code, status: m.status }, 'request rejected');
    reply.status(m.status).send({ error: { code: m.code, message: m.message, ...(m.details?.length ? { details: m.details } : {}), requestId: req.id } });
  });
}, { name: 'error-handler' });
