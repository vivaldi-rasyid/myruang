/** Konfigurasi lingkungan (Vite: `VITE_*` di `.env` / saat build). */
const base = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:3000'

export const env = {
  /** Origin backend tanpa garis miring akhir, mis. `http://localhost:3000`. */
  apiBaseUrl: base.replace(/\/+$/, ''),
  apiPrefix: '/api/v1',
} as const

export const apiUrl = (path: string) => `${env.apiBaseUrl}${env.apiPrefix}${path}`

/** Path relatif dari API (mis. `/uploads/...`) → URL penuh. */
export const assetUrl = (path: string) => (path.startsWith('http') ? path : `${env.apiBaseUrl}${path}`)
