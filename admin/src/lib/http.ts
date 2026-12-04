import { apiUrl } from './env'
import { ApiError } from './api-error'
import { tokenStore } from './token-store'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, string | number | boolean | undefined | null>
  body?: unknown
  /** `false` = tanpa Authorization & tanpa refresh otomatis (login/refresh/logout). */
  auth?: boolean
  signal?: AbortSignal
  /** `'file'` = unduhan berkas (mengembalikan `DownloadedFile`) alih-alih JSON. */
  responseType?: 'file'
}

export interface DownloadedFile {
  blob: Blob
  filename: string | null
}

type Listener = () => void
const expiredListeners = new Set<Listener>()

/** Dipanggil saat refresh gagal (sesi tidak bisa dipulihkan). */
export const onSessionExpired = (fn: Listener) => {
  expiredListeners.add(fn)
  return () => expiredListeners.delete(fn)
}

const REFRESHABLE = new Set(['TOKEN_EXPIRED', 'INVALID_TOKEN', 'UNAUTHORIZED'])

async function parse(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

async function send<T>(path: string, o: RequestOptions, retried: boolean): Promise<T> {
  const url = new URL(apiUrl(path))
  for (const [k, v] of Object.entries(o.query ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  const headers: Record<string, string> = { Accept: 'application/json' }
  const isForm = typeof FormData !== 'undefined' && o.body instanceof FormData
  // FormData: biarkan browser menetapkan Content-Type multipart + boundary.
  if (o.body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  const access = o.auth === false ? null : tokenStore.getAccess()
  if (access) headers.Authorization = `Bearer ${access}`

  let res: Response
  try {
    res = await fetch(url, {
      method: o.method ?? 'GET',
      headers,
      body: o.body === undefined ? undefined : isForm ? (o.body as FormData) : JSON.stringify(o.body),
      signal: o.signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw ApiError.network()
  }

  if (res.ok && o.responseType === 'file') {
    const cd = res.headers.get('content-disposition') ?? ''
    return { blob: await res.blob(), filename: /filename="([^"]+)"/.exec(cd)?.[1] ?? null } as T
  }
  const body = await parse(res)
  if (res.ok) return body as T

  const err =
    ApiError.fromBody(res.status, body) ??
    new ApiError({ code: 'UNKNOWN', message: 'Terjadi kesalahan. Coba lagi.', status: res.status })

  if (res.status === 401 && o.auth !== false && !retried && REFRESHABLE.has(err.code)) {
    const refreshed = await refreshTokens(access)
    if (refreshed) return send<T>(path, o, true)
  }
  throw err
}

export const request = <T>(path: string, o: RequestOptions = {}) => send<T>(path, o, false)

// ── Refresh token: satu penerbangan + kunci lintas tab ─────────────────────────
// Refresh token dirotasi server; memakai token lama dua kali = TOKEN_REUSED dan
// seluruh sesi dicabut. Karena itu refresh (a) dibagi antar request di tab ini
// (`inflight`) dan (b) diserialisasi lintas tab lewat Web Locks, selalu membaca
// refresh token TERBARU dari localStorage.
type RefreshResult = 'ok' | 'rejected' | 'network'
let inflight: Promise<boolean> | null = null

async function doRefresh(failedAccess: string | null): Promise<RefreshResult> {
  // Tab lain mungkin sudah memutar token sementara kita menunggu kunci.
  if (failedAccess !== null && tokenStore.getAccess() !== failedAccess) return 'ok'
  const refresh = tokenStore.getRefresh()
  if (!refresh) return 'rejected'
  try {
    const pair = await send<{ accessToken: string; refreshToken: string }>(
      '/auth/refresh',
      { method: 'POST', body: { refreshToken: refresh }, auth: false },
      true,
    )
    tokenStore.set(pair)
    return 'ok'
  } catch (e) {
    // Gangguan jaringan sementara ≠ sesi tidak valid: token dipertahankan.
    return e instanceof ApiError && e.isNetwork ? 'network' : 'rejected'
  }
}

export function refreshTokens(failedAccess: string | null = null): Promise<boolean> {
  inflight ??= (async () => {
    try {
      const run = () => doRefresh(failedAccess)
      const locks = (globalThis.navigator as Navigator | undefined)?.locks
      const result = locks ? await locks.request('myruang-admin-refresh', run) : await run()
      if (result === 'rejected') {
        tokenStore.clear()
        expiredListeners.forEach((f) => f())
      }
      return result === 'ok'
    } finally {
      inflight = null
    }
  })()
  return inflight
}
