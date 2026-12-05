import { env } from '@/lib/env'

/**
 * Jam aplikasi. = jam browser, kecuali server memakai tanggal demo (`DEMO_NOW`): saat start,
 * selisih jam server–browser dihitung dari `GET /time`. Gagal = tetap jam browser.
 */
let offsetMs = 0

export const appNowMs = () => Date.now() + offsetMs

export async function syncClock(): Promise<void> {
  try {
    const before = Date.now()
    const res = await fetch(`${env.apiBaseUrl}/time`, { signal: AbortSignal.timeout(3000) })
    const after = Date.now()
    const body = (await res.json()) as { now: string }
    offsetMs = new Date(body.now).getTime() - (before + after) / 2
  } catch {
    offsetMs = 0
  }
}
