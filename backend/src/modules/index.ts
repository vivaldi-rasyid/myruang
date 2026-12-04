import type { FastifyPluginAsync } from 'fastify';
import health from './health/routes.js';
import auth from './auth/routes.js';
import users from './users/routes.js';
import rooms from './rooms/routes.js';
import adminRooms from './rooms/admin-routes.js';
import reservations from './reservations/routes.js';
import checkins from './checkins/routes.js';
import status from './status/routes.js';
import reports from './reports/routes.js';
import notifications from './notifications/routes.js';
import calendar from './calendar/routes.js';
import analytics from './analytics/routes.js';
import insights from './insights/routes.js';
import audit from './audit/routes.js';

/**
 * Konvensi modul: src/modules/<nama>/{routes.ts, schema.ts, service.ts}
 *  - routes.ts  : FastifyPluginAsyncZod, hanya HTTP (validasi Zod, status, tag OpenAPI, guard auth)
 *  - schema.ts  : skema Zod request/response (satu sumber untuk validasi + OpenAPI + tipe)
 *  - service.ts : logika bisnis & akses Prisma, melempar AppError (lib/errors.ts)
 * Modul bisnis ada di bawah /api/v1. Health ada di root.
 */
export const registerModules: FastifyPluginAsync<{ loginRateMax: number }> = async (app, opts) => {
  await app.register(health);
  await app.register(async (api) => {
    await api.register(auth, { loginRateMax: opts.loginRateMax });
    await api.register(users);
    await api.register(rooms);
    await api.register(adminRooms);
    await api.register(reservations);
    await api.register(checkins);
    await api.register(status);
    await api.register(reports);
    await api.register(notifications);
    await api.register(calendar);
    await api.register(analytics);
    await api.register(insights);
    await api.register(audit);
  }, { prefix: '/api/v1' });
};
