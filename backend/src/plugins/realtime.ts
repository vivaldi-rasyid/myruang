import fp from 'fastify-plugin';
import { Server } from 'socket.io';
import { z } from 'zod';
import { config } from '../config.js';
import { deriveStatuses } from '../lib/room-status.js';
import { notifySavedAvailable } from '../lib/saved-alerts.js';
import { verifyAccessToken } from '../modules/auth/tokens.js';
import { appNow, appNowMs } from '../lib/clock.js';

export interface RoomStatusPayload {
  roomId: string;
  status: { status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED'; source: string | null; since: string | null; until: string | null };
  at: string;
}
export interface Realtime {
  io: Server;
  /** Dorong notifikasi in-app ke satu pengguna (`user:<id>`) atau semua admin (`admins`). Tidak pernah melempar. */
  pushNotification(target: { userId: string } | 'admins', payload: object): void;
  /** Hitung ulang status ruangan & siarkan `room:status` ke `room:<id>` dan `rooms:all`. Tidak pernah melempar. */
  roomChanged(roomId: string): Promise<void>;
}
declare module 'fastify' { interface FastifyInstance { realtime: Realtime } }

const Ids = z.array(z.uuid()).max(200);

/**
 * Socket.IO (COM-1). Klien: `io(url, { auth: { token: <accessToken> } })`, lalu
 *  - emit `rooms:subscribe` [roomId…] / `rooms:unsubscribe` [roomId…] / `rooms:watch-all` (semua perubahan, untuk Home/daftar)
 *  - terima `room:status` { roomId, status, at }; `notification:new` (notifikasi in-app: otomatis ke `user:<id>`, admin juga ke `admins`).
 * Server single-instance; untuk >1 instance pasang adapter (Redis) di Fase 9.
 */
export default fp(async (app) => {
  const io = new Server(app.server, { cors: { origin: config.corsOrigins, credentials: true }, serveClient: false });
  const timers = new Map<string, NodeJS.Timeout>();
  const lastStatus = new Map<string, string>(); // untuk mendeteksi transisi → Available (SAVED_ROOM_AVAILABLE)

  io.use(async (socket, next) => {
    try {
      const raw = (socket.handshake.auth as { token?: string })?.token ?? socket.handshake.headers.authorization?.replace(/^Bearer /, '');
      if (!raw) return next(new Error('UNAUTHORIZED'));
      const claims = await verifyAccessToken(raw);
      const u = await app.prisma.user.findUnique({ where: { id: claims.sub }, select: { id: true, role: true, isActive: true, deletedAt: true, mustChangePassword: true } });
      if (!u || !u.isActive || u.deletedAt || u.mustChangePassword) return next(new Error('UNAUTHORIZED'));
      socket.data.userId = u.id;
      socket.data.role = u.role;
      next();
    } catch { next(new Error('UNAUTHORIZED')); }
  });

  io.on('connection', (socket) => {
    void socket.join(`user:${socket.data.userId}`);
    if (socket.data.role === 'ADMIN') void socket.join('admins');
    const ack = (cb: unknown, v: object) => { if (typeof cb === 'function') cb(v); };
    socket.on('rooms:subscribe', (ids: unknown, cb?: unknown) => {
      const p = Ids.safeParse(ids);
      if (!p.success) return ack(cb, { ok: false, error: 'VALIDATION_ERROR' });
      for (const id of p.data) void socket.join(`room:${id}`);
      ack(cb, { ok: true });
    });
    socket.on('rooms:unsubscribe', (ids: unknown, cb?: unknown) => {
      const p = Ids.safeParse(ids);
      if (!p.success) return ack(cb, { ok: false, error: 'VALIDATION_ERROR' });
      for (const id of p.data) void socket.leave(`room:${id}`);
      ack(cb, { ok: true });
    });
    socket.on('rooms:watch-all', (cb?: unknown) => { void socket.join('rooms:all'); ack(cb, { ok: true }); });
  });

  const realtime: Realtime = {
    io,
    pushNotification(target, payload) {
      try { io.to(target === 'admins' ? 'admins' : `user:${target.userId}`).emit('notification:new', payload); } catch (err) { app.log.warn({ err }, 'push notifikasi gagal'); }
    },
    async roomChanged(roomId) {
      try {
        const now = appNow();
        const s = (await deriveStatuses(app.prisma, [roomId], now)).get(roomId)!;
        const payload: RoomStatusPayload = {
          roomId, at: now.toISOString(),
          status: { status: s.status, source: s.source, since: s.since?.toISOString() ?? null, until: s.until?.toISOString() ?? null },
        };
        io.to(`room:${roomId}`).to('rooms:all').emit('room:status', payload);
        const prev = lastStatus.get(roomId);
        lastStatus.set(roomId, s.status);
        if (s.status === 'AVAILABLE' && prev && prev !== 'AVAILABLE') void notifySavedAvailable(app.prisma, realtime, roomId, now);
        // Status berbatas waktu (TTL manual, reservasi, override admin): siarkan ulang saat berakhir.
        clearTimeout(timers.get(roomId));
        timers.delete(roomId);
        if (s.until) {
          const delay = s.until.getTime() - appNowMs() + 200;
          if (delay > 0 && delay < 2 ** 31 - 1) {
            const t = setTimeout(() => { timers.delete(roomId); void realtime.roomChanged(roomId); }, delay);
            t.unref();
            timers.set(roomId, t);
          }
        }
      } catch (err) { app.log.warn({ err, roomId }, 'realtime roomChanged gagal'); }
    },
  };
  app.decorate('realtime', realtime);

  app.addHook('onClose', async () => {
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
    io.disconnectSockets(true);
    io.engine.close();
  });
}, { name: 'realtime', dependencies: ['prisma'] });
