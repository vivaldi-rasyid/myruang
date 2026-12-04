import { vi } from 'vitest'

export interface Call {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
  auth: string | null
}
type Handler = (c: Call) => { status?: number; body?: unknown } | undefined

/** Mengganti `fetch` global dengan penangan skrip; mengembalikan log permintaan. */
export function mockApi(handler: Handler) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: URL | string, init?: RequestInit) => {
      const url = new URL(String(input))
      const headers = (init?.headers ?? {}) as Record<string, string>
      const call: Call = {
        method: init?.method ?? 'GET',
        path: url.pathname.replace('/api/v1', ''),
        query: url.searchParams,
        body: init?.body instanceof FormData ? init.body : init?.body ? JSON.parse(String(init.body)) : undefined,
        auth: headers.Authorization ?? null,
      }
      calls.push(call)
      const r = handler(call) ?? { status: 404, body: { error: { code: 'NOT_FOUND', message: 'x' } } }
      const status = r.status ?? 200
      return new Response(r.body === undefined ? '' : JSON.stringify(r.body), { status })
    }),
  )
  return calls
}

export const err = (code: string, message = 'x') => ({ error: { code, message, requestId: 'r1' } })

export const adminUser = (over: Record<string, unknown> = {}) => ({
  id: 'u1',
  name: 'Admin Fasilitas',
  email: 'admin.fasilitas@telkomuniversity.ac.id',
  nimNip: null,
  role: 'ADMIN',
  isActive: true,
  mustChangePassword: false,
  ...over,
})
