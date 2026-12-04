import type { PrismaClient } from '@prisma/client';

/** Setting numerik runtime (tabel `settings`), dengan nilai bawaan bila belum ada/tidak valid. */
export async function numSetting(db: PrismaClient, key: string, fallback: number): Promise<number> {
  const s = await db.setting.findUnique({ where: { key } });
  return typeof s?.value === 'number' && s.value > 0 ? s.value : fallback;
}
export const SETTINGS = {
  openMinutesBefore: ['checkin.open_minutes_before', 15],
  maxDurationMinutes: ['checkin.max_duration_minutes', 240],
} as const;
