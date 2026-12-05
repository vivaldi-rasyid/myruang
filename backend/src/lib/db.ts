import { Prisma, PrismaClient } from '@prisma/client';
import { appNow, isDemoClock } from './clock.js';

/**
 * Mode demo (DEMO_NOW): `createdAt`/`updatedAt` otomatis diisi engine Prisma dengan jam asli,
 * sehingga baris baru akan "bertanggal hari ini asli" padahal jam aplikasi dikunci ke tanggal demo.
 * Ekstensi ini mengisi kolom itu dengan jam aplikasi bila belum diisi eksplisit.
 * Di luar mode demo tidak ada yang berubah (client biasa).
 */
function withDemoTimestamps(base: PrismaClient): PrismaClient {
  const fieldsOf = new Map<string, { created: boolean; updated: boolean }>();
  for (const m of Prisma.dmmf.datamodel.models) {
    fieldsOf.set(m.name, {
      created: m.fields.some((f) => f.name === 'createdAt' && f.hasDefaultValue),
      updated: m.fields.some((f) => f.name === 'updatedAt' && f.isUpdatedAt),
    });
  }
  const stampCreate = (model: string, data: Record<string, unknown> | undefined) => {
    const f = fieldsOf.get(model);
    if (!f || !data) return;
    const t = appNow();
    if (f.created && data.createdAt === undefined) data.createdAt = t;
    if (f.updated && data.updatedAt === undefined) data.updatedAt = t;
  };
  const stampUpdate = (model: string, data: Record<string, unknown> | undefined) => {
    const f = fieldsOf.get(model);
    if (f?.updated && data && data.updatedAt === undefined) data.updatedAt = appNow();
  };
  type Args = { data?: unknown; create?: unknown; update?: unknown };
  const ext = base.$extends({
    query: {
      $allModels: {
        async create({ model, args, query }) {
          stampCreate(model, (args as Args).data as Record<string, unknown>);
          return query(args);
        },
        async createMany({ model, args, query }) {
          const d = (args as Args).data;
          for (const row of (Array.isArray(d) ? d : [d]) as Record<string, unknown>[]) stampCreate(model, row);
          return query(args);
        },
        async upsert({ model, args, query }) {
          stampCreate(model, (args as Args).create as Record<string, unknown>);
          stampUpdate(model, (args as Args).update as Record<string, unknown>);
          return query(args);
        },
        async update({ model, args, query }) {
          stampUpdate(model, (args as Args).data as Record<string, unknown>);
          return query(args);
        },
        async updateMany({ model, args, query }) {
          stampUpdate(model, (args as Args).data as Record<string, unknown>);
          return query(args);
        },
      },
    },
  });
  return ext as unknown as PrismaClient;
}

export const createPrisma = (): PrismaClient => {
  const base = new PrismaClient();
  return isDemoClock ? withDemoTimestamps(base) : base;
};
export type { PrismaClient };
