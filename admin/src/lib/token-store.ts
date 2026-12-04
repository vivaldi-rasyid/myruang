/**
 * Penyimpanan token admin.
 *
 * - Access token (15 mnt) hanya di memori.
 * - Refresh token (rotasi, 14 hari) di `localStorage` agar sesi bertahan setelah
 *   muat ulang & dibagi antar tab. Konsekuensi: rentan dibaca skrip bila ada XSS —
 *   mitigasinya CSP + tidak memakai `dangerouslySetInnerHTML` (dicatat di dokumen).
 */
const KEY = 'myruang.admin.refreshToken'

let accessToken: string | null = null

export const tokenStore = {
  getAccess: () => accessToken,
  getRefresh: (): string | null => {
    try {
      return localStorage.getItem(KEY)
    } catch {
      return null
    }
  },
  set(pair: { accessToken: string; refreshToken: string }) {
    accessToken = pair.accessToken
    try {
      localStorage.setItem(KEY, pair.refreshToken)
    } catch {
      /* penyimpanan dinonaktifkan: sesi hanya hidup di memori */
    }
  },
  clear() {
    accessToken = null
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* abaikan */
    }
  },
}
