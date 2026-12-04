import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { commonErrors } from '../../lib/schemas.js';
import { createAuthProvider } from './provider.js';
import { ChangePasswordBody, LoginBody, LoginResponse, RefreshBody, Success, TokenPair, UserDto } from './schema.js';
import { AuthService } from './service.js';

const routes: FastifyPluginAsyncZod<{ loginRateMax: number }> = async (app, opts) => {
  const svc = new AuthService(app.prisma, createAuthProvider(app.prisma));
  const client = (req: { ip: string; headers: Record<string, unknown> }) => ({ ip: req.ip, userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined });

  app.post('/auth/login', {
    config: {
      rateLimit: {
        max: opts.loginRateMax, timeWindow: '1 minute',
        keyGenerator: (req) => `${req.ip}:${String((req.body as { email?: string } | undefined)?.email ?? '').toLowerCase()}`,
      },
    },
    schema: { tags: ['auth'], summary: 'Masuk (email kampus + kata sandi)', body: LoginBody, response: { 200: LoginResponse, ...commonErrors, 429: commonErrors[400] } },
  }, async (req) => svc.login(req.body.email, req.body.password, client(req)));

  app.post('/auth/refresh', {
    schema: { tags: ['auth'], summary: 'Tukar refresh token (rotasi) → pasangan token baru', body: RefreshBody, response: { 200: TokenPair, ...commonErrors } },
  }, async (req) => svc.refresh(req.body.refreshToken, client(req)));

  app.post('/auth/logout', {
    schema: { tags: ['auth'], summary: 'Keluar: cabut seluruh sesi (family) refresh token ini', body: RefreshBody, response: { 200: Success, ...commonErrors } },
  }, async (req) => { await svc.logout(req.body.refreshToken); return { success: true as const }; });

  app.get('/auth/me', {
    config: { allowMustChange: true },
    preHandler: [app.authenticate],
    schema: { tags: ['auth'], summary: 'Profil akun yang sedang masuk', security: [{ bearerAuth: [] }], response: { 200: UserDto, ...commonErrors } },
  }, async (req) => svc.me(req.auth!.id));

  app.post('/auth/change-password', {
    config: { allowMustChange: true },
    preHandler: [app.authenticate],
    schema: { tags: ['auth'], summary: 'Ganti kata sandi (mencabut semua sesi lain, menerbitkan token baru)', security: [{ bearerAuth: [] }], body: ChangePasswordBody, response: { 200: TokenPair, ...commonErrors } },
  }, async (req) => svc.changePassword(req.auth!.id, req.body.currentPassword, req.body.newPassword, client(req)));
};
export default routes;
