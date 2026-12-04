export interface FieldError {
  path: string
  message: string
}

/**
 * Error seragam dari API: `{ error: { code, message, details, requestId } }`.
 * Kegagalan jaringan/HTTP lain dipetakan ke tipe ini oleh `request()`.
 */
export class ApiError extends Error {
  readonly code: string
  readonly status: number | null
  readonly details: FieldError[]
  readonly requestId?: string

  constructor(init: {
    code: string
    message: string
    status?: number | null
    details?: FieldError[]
    requestId?: string
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.code = init.code
    this.status = init.status ?? null
    this.details = init.details ?? []
    this.requestId = init.requestId
  }

  get isNetwork() {
    return this.code === 'NETWORK_ERROR'
  }

  /** Pesan galat untuk satu field form. */
  fieldMessage(path: string): string | undefined {
    return this.details.find((d) => d.path === path)?.message
  }

  static network() {
    return new ApiError({
      code: 'NETWORK_ERROR',
      message: 'Tidak dapat terhubung ke server. Periksa koneksi internet.',
    })
  }

  /** Bentuk dari body respons error backend; `null` bila bukan format itu. */
  static fromBody(status: number, body: unknown): ApiError | null {
    if (typeof body !== 'object' || body === null) return null
    const e = (body as { error?: unknown }).error
    if (typeof e !== 'object' || e === null) return null
    const x = e as Record<string, unknown>
    const details = Array.isArray(x.details)
      ? x.details
          .filter((d): d is Record<string, unknown> => typeof d === 'object' && d !== null)
          .map((d) => ({ path: String(d.path ?? ''), message: String(d.message ?? '') }))
      : []
    return new ApiError({
      code: String(x.code ?? 'UNKNOWN'),
      message: String(x.message ?? 'Terjadi kesalahan.'),
      status,
      details,
      requestId: typeof x.requestId === 'string' ? x.requestId : undefined,
    })
  }
}

export const toApiError = (e: unknown): ApiError =>
  e instanceof ApiError
    ? e
    : new ApiError({ code: 'UNKNOWN', message: 'Terjadi kesalahan. Coba lagi.' })
