import type { PrismaClient } from '@prisma/client';
import { decryptSecret } from '../../lib/crypto.js';
import type { Realtime } from '../../plugins/realtime.js';
import { providers } from './provider.js';
import { appNow } from '../../lib/clock.js';

const DAY = 86_400_000;
export const SYNC_PAST_DAYS = 1;
export const SYNC_FUTURE_DAYS = 45;
const STALE_SYNC_MS = 5 * 60_000;

export interface SyncResult { id: string; ok: boolean; skipped?: 'BUSY' | 'DISABLED' | 'NOT_FOUND'; events: number; error?: string }

/**
 * Sinkronkan satu kalender → `calendar_events`. Gagal ⇒ status FAILED + pesan, event lama DIPERTAHANKAN (fallback FR-U06).
 * Klaim atomik (SYNCING) mencegah sinkron ganda; klaim basi (>5 mnt) boleh diambil alih.
 */
export async function syncCalendar(prisma: PrismaClient, rt: Realtime | null, id: string, now = appNow(), force = false): Promise<SyncResult> {
  const cal = await prisma.calendarConfig.findUnique({ where: { id }, include: { mappings: { include: { room: { select: { id: true, number: true, deletedAt: true } } } } } });
  if (!cal) return { id, ok: false, skipped: 'NOT_FOUND', events: 0 };
  if (!cal.syncEnabled && !force) return { id, ok: false, skipped: 'DISABLED', events: 0 };
  const claim = await prisma.calendarConfig.updateMany({ where: { id, OR: [{ syncStatus: { not: 'SYNCING' } }, { updatedAt: { lt: new Date(now.getTime() - STALE_SYNC_MS) } }] }, data: { syncStatus: 'SYNCING' } });
  if (claim.count === 0) return { id, ok: false, skipped: 'BUSY', events: 0 };

  const rooms = cal.mappings.map((m) => m.room).filter((r) => !r.deletedAt);
  const window = { from: new Date(now.getTime() - SYNC_PAST_DAYS * DAY), to: new Date(now.getTime() + SYNC_FUTURE_DAYS * DAY) };
  try {
    const credentials = cal.credentialsEnc ? (JSON.parse(decryptSecret(cal.credentialsEnc)) as { refreshToken?: string }) : null;
    const fetched = await providers[cal.provider].fetchEvents({ calendar: { externalId: cal.externalId, accountEmail: cal.accountEmail, credentials }, window, rooms });
    let count = 0;
    await prisma.$transaction(async (tx) => {
      for (const r of rooms) {
        const evs = fetched.get(r.id) ?? [];
        const keep = new Set<string>();
        for (const e of evs) {
          if (!(e.endsAt > e.startsAt)) continue; // skip event tidak valid (constraint DB)
          keep.add(e.externalId); count++;
          await tx.calendarEvent.upsert({
            where: { calendarId_externalId_roomId: { calendarId: id, externalId: e.externalId, roomId: r.id } },
            update: { title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, syncedAt: now },
            create: { calendarId: id, roomId: r.id, externalId: e.externalId, title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, syncedAt: now },
          });
        }
        // event di jendela sinkron yang sudah hilang dari sumber → hapus
        await tx.calendarEvent.deleteMany({ where: { calendarId: id, roomId: r.id, endsAt: { gt: window.from }, startsAt: { lt: window.to }, externalId: { notIn: [...keep] } } });
      }
      await tx.calendarConfig.update({ where: { id }, data: { syncStatus: 'OK', lastSyncAt: now, lastError: null } });
    });
    for (const r of rooms) void rt?.roomChanged(r.id);
    return { id, ok: true, events: count };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : 'Sinkronisasi gagal').slice(0, 300);
    await prisma.calendarConfig.update({ where: { id }, data: { syncStatus: 'FAILED', lastError: msg } });
    return { id, ok: false, events: 0, error: msg };
  }
}

/** Kalender aktif yang sudah jatuh tempo sinkron (interval per kalender). */
export async function runDueSyncs(prisma: PrismaClient, rt: Realtime | null, now = appNow()) {
  const cals = await prisma.calendarConfig.findMany({ where: { syncEnabled: true }, select: { id: true, lastSyncAt: true, syncIntervalMin: true, syncStatus: true, updatedAt: true } });
  const due = cals.filter((c) => !c.lastSyncAt || now.getTime() - c.lastSyncAt.getTime() >= c.syncIntervalMin * 60_000)
    // FAILED: coba lagi tiap interval sejak percobaan terakhir (updatedAt), bukan tiap menit
    .filter((c) => c.syncStatus !== 'FAILED' || now.getTime() - c.updatedAt.getTime() >= c.syncIntervalMin * 60_000);
  const out: SyncResult[] = [];
  for (const c of due) out.push(await syncCalendar(prisma, rt, c.id, now));
  return out;
}
