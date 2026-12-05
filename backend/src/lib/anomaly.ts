import type { AnomalyType, PrismaClient } from '@prisma/client';
import type { Realtime } from '../plugins/realtime.js';
import { notifyAdmins } from './notify.js';
import { numSetting, SETTINGS } from './settings.js';
import { appNow } from './clock.js';

const MIN = 60_000;
export const SHORT_MIN = 2;          // < 2 menit (A-11)
export const SIGMA = 3;              // > rata-rata + 3σ (A-11)
export const MIN_SAMPLES = 30;       // statistik σ baru dipakai bila cukup data
export const FLAP_EVENTS = 6;        // ≥ 6 laporan crowdsourcing dalam 15 mnt pada satu ruangan
export const FLAP_WINDOW_MIN = 15;

/**
 * FR-X02 (AI-2) — heuristik sederhana (A-11), bukan ML. Idempoten: satu bendera per (reservasi, jenis).
 * Memeriksa sesi COMPLETED dalam `lookbackH` jam terakhir + pola status berkedip. Bendera masuk antrean moderasi (/admin/anomalies).
 */
export async function detectAnomalies(prisma: PrismaClient, rt: Realtime | null, now = appNow(), lookbackH = 24) {
  const maxDur = await numSetting(prisma, ...SETTINGS.maxDurationMinutes);
  const dur = (a: Date, b: Date) => (b.getTime() - a.getTime()) / MIN;

  const hist = await prisma.reservation.findMany({ where: { status: 'COMPLETED', checkedInAt: { not: null }, checkedOutAt: { gt: new Date(now.getTime() - 90 * 24 * 60 * MIN) } }, select: { checkedInAt: true, checkedOutAt: true } });
  const ds = hist.map((h) => dur(h.checkedInAt!, h.checkedOutAt!));
  const mean = ds.reduce((s, x) => s + x, 0) / (ds.length || 1);
  const sd = Math.sqrt(ds.reduce((s, x) => s + (x - mean) ** 2, 0) / (ds.length || 1));

  const recent = await prisma.reservation.findMany({
    where: { status: 'COMPLETED', checkedInAt: { not: null }, checkedOutAt: { gt: new Date(now.getTime() - lookbackH * 60 * MIN) } },
    select: { id: true, roomId: true, code: true, checkedInAt: true, checkedOutAt: true, autoCheckedOut: true, anomalies: { select: { type: true } } },
  });
  const created: { roomId: string; reservationId: string | null; type: AnomalyType; detail: string }[] = [];
  for (const r of recent) {
    const d = dur(r.checkedInAt!, r.checkedOutAt!);
    const has = new Set(r.anomalies.map((a) => a.type));
    const add = (type: AnomalyType, detail: string) => { if (!has.has(type)) created.push({ roomId: r.roomId, reservationId: r.id, type, detail }); };
    if (d > maxDur) add('OVER_LIMIT', `${r.code}: durasi ${Math.round(d)} mnt melebihi batas ${maxDur} mnt.`);
    if (ds.length >= MIN_SAMPLES && sd > 0 && d > mean + SIGMA * sd) add('LONG_DURATION', `${r.code}: durasi ${Math.round(d)} mnt > rata-rata ${Math.round(mean)} + ${SIGMA}σ (${Math.round(mean + SIGMA * sd)} mnt).`);
    if (d < SHORT_MIN && !r.autoCheckedOut) add('SHORT_DURATION', `${r.code}: check-in hanya ${d.toFixed(1)} mnt (< ${SHORT_MIN} mnt).`);
  }

  // STATUS_FLAPPING: ruangan dengan ≥ N pembaruan manual dalam 15 menit, belum ada bendera terbuka 1 jam terakhir
  const since = new Date(now.getTime() - FLAP_WINDOW_MIN * MIN);
  const flapping = await prisma.roomStatusEvent.groupBy({ by: ['roomId'], where: { source: 'MANUAL', createdAt: { gt: since } }, _count: { _all: true }, having: { roomId: { _count: { gte: FLAP_EVENTS } } } });
  for (const f of flapping) {
    const recentFlag = await prisma.anomalyFlag.findFirst({ where: { roomId: f.roomId, type: 'STATUS_FLAPPING', createdAt: { gt: new Date(now.getTime() - 60 * MIN) } }, select: { id: true } });
    if (!recentFlag) created.push({ roomId: f.roomId, reservationId: null, type: 'STATUS_FLAPPING', detail: `${f._count._all} pembaruan status manual dalam ${FLAP_WINDOW_MIN} menit.` });
  }

  if (created.length) {
    await prisma.anomalyFlag.createMany({ data: created });
    if (rt) await notifyAdmins(prisma, rt, { type: 'ADMIN_ALERT', title: 'Anomali baru terdeteksi', body: `${created.length} anomali check-in perlu ditinjau.`, data: { anomalies: created.length } });
  }
  return { created: created.length, byType: created.reduce<Record<string, number>>((m, c) => ({ ...m, [c.type]: (m[c.type] ?? 0) + 1 }), {}), stats: { samples: ds.length, mean, sd } };
}
