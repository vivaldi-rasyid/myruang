import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api-error'
import { onSessionExpired, request } from './http'
import { tokenStore } from './token-store'
import { err, mockApi } from '@/test/mock-api'

const fail = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('harus gagal')
    },
    (x: unknown) => x as ApiError,
  )

beforeEach(() => {
  tokenStore.clear()
})

describe('request', () => {
  it('memetakan error seragam ke ApiError (+ detail field)', async () => {
    mockApi(() => ({
      status: 400,
      body: { error: { code: 'VALIDATION_ERROR', message: 'Tidak valid', details: [{ path: 'email', message: 'Wajib' }], requestId: 'abc' } },
    }))
    const e = await fail(request('/x', { method: 'POST', body: {}, auth: false }))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('VALIDATION_ERROR')
    expect(e.status).toBe(400)
    expect(e.fieldMessage('email')).toBe('Wajib')
    expect(e.requestId).toBe('abc')
  })

  it('gangguan jaringan → NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')))
    const e = await fail(request('/x'))
    expect(e.isNetwork).toBe(true)
  })

  it('401 kedaluwarsa → refresh sekali, token diputar, request diulang', async () => {
    tokenStore.set({ accessToken: 'old', refreshToken: 'r0' })
    const calls = mockApi((c) => {
      if (c.path === '/auth/refresh') return { body: { accessToken: 'new', refreshToken: 'r1' } }
      return c.auth === 'Bearer new' ? { body: { ok: true } } : { status: 401, body: err('TOKEN_EXPIRED') }
    })
    expect(await request('/me')).toEqual({ ok: true })
    expect(tokenStore.getRefresh()).toBe('r1')
    expect(calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1)
  })

  it('request paralel yang kedaluwarsa → hanya SATU refresh (cegah TOKEN_REUSED)', async () => {
    tokenStore.set({ accessToken: 'old', refreshToken: 'r0' })
    const calls = mockApi((c) => {
      if (c.path === '/auth/refresh') return { body: { accessToken: 'new', refreshToken: 'r1' } }
      return c.auth === 'Bearer new' ? { body: { path: c.path } } : { status: 401, body: err('TOKEN_EXPIRED') }
    })
    const rs = await Promise.all([request('/a'), request('/b'), request('/c')])
    expect(rs).toEqual([{ path: '/a' }, { path: '/b' }, { path: '/c' }])
    expect(calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1)
  })

  it('refresh ditolak → token dihapus + onSessionExpired', async () => {
    tokenStore.set({ accessToken: 'old', refreshToken: 'r0' })
    mockApi((c) => (c.path === '/auth/refresh' ? { status: 401, body: err('TOKEN_REUSED') } : { status: 401, body: err('TOKEN_EXPIRED') }))
    const expired = vi.fn()
    const off = onSessionExpired(expired)
    await expect(request('/me')).rejects.toBeInstanceOf(ApiError)
    off()
    expect(expired).toHaveBeenCalled()
    expect(tokenStore.getRefresh()).toBeNull()
  })

  it('refresh gagal karena jaringan → token dipertahankan', async () => {
    tokenStore.set({ accessToken: 'old', refreshToken: 'r0' })
    let n = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        if (n++ === 0) return new Response(JSON.stringify(err('TOKEN_EXPIRED')), { status: 401 })
        throw new TypeError('offline')
      }),
    )
    await expect(request('/me')).rejects.toBeInstanceOf(ApiError)
    expect(tokenStore.getRefresh()).toBe('r0')
  })

  it('401 INVALID_CREDENTIALS pada login tidak memicu refresh', async () => {
    tokenStore.set({ accessToken: 'old', refreshToken: 'r0' })
    const calls = mockApi(() => ({ status: 401, body: err('INVALID_CREDENTIALS') }))
    const e = await fail(request('/auth/login', { method: 'POST', body: {}, auth: false }))
    expect(e.code).toBe('INVALID_CREDENTIALS')
    expect(calls).toHaveLength(1)
  })
})
