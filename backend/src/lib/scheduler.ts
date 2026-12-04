import type { PrismaClient } from '@prisma/client';
import type { FastifyBaseLogger } from 'fastify';
import type { Realtime } from '../plugins/realtime.js';
import { runDueSyncs } from '../modules/calendar/sync.js';
import { detectAnomalies } from './anomaly.js';
import { sendReminders } from './reminders.js';
import { sweep } from './sweeper.js';

/**
 * Pekerjaan berkala (dipanggil server.ts tiap menit; tiap job terisolasi — satu gagal tidak menghentikan yang lain):
 * sweeper (auto-checkout/no-show), pengingat, sinkron kalender jatuh tempo, deteksi anomali (tiap `anomalyEvery` putaran).
 * Satu instance saja; multi-instance perlu penguncian (Fase 9).
 */
let tick = 0;
export async function runJobs(prisma: PrismaClient, rt: Realtime, log?: FastifyBaseLogger, anomalyEvery = 5) {
  const t = tick++;
  const jobs: [string, () => Promise<unknown>][] = [
    ['sweep', () => sweep(prisma, rt)],
    ['reminders', () => sendReminders(prisma, rt)],
    ['calendar-sync', () => runDueSyncs(prisma, rt)],
    ...(t % anomalyEvery === 0 ? [['anomaly', () => detectAnomalies(prisma, rt)] as [string, () => Promise<unknown>]] : []),
  ];
  for (const [name, fn] of jobs) {
    try { await fn(); } catch (err) { log?.error({ err, job: name }, 'job gagal'); }
  }
}
