import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, toApiError } from '@/lib/api-error'
import { onSessionExpired, refreshTokens } from '@/lib/http'
import { tokenStore } from '@/lib/token-store'
import { authApi, type User } from './auth-api'

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn'

interface AuthValue {
  status: AuthStatus
  user: User | null
  /** Masuk sebagai ADMIN. Akun non-admin ditolak dan sesinya dicabut. */
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  /** Setelah ganti kata sandi: token baru sudah tersimpan; muat ulang profil. */
  reloadUser: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export const NOT_ADMIN_MESSAGE =
  'Halaman ini khusus akun Admin. Mahasiswa memakai aplikasi MyRuang di ponsel.'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<User | null>(null)
  const qc = useQueryClient()
  const started = useRef(false)

  const clearSession = useCallback(() => {
    tokenStore.clear()
    setUser(null)
    setStatus('signedOut')
    qc.clear()
  }, [qc])

  // Pulihkan sesi dari refresh token tersimpan (sekali saat start).
  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      if (!tokenStore.getRefresh()) return setStatus('signedOut')
      try {
        if (!tokenStore.getAccess() && !(await refreshTokens())) {
          // 'network' → pertahankan token tetapi minta masuk ulang; 'rejected' sudah dibersihkan.
          return setStatus('signedOut')
        }
        const me = await authApi.me()
        if (me.role !== 'ADMIN') return clearSession()
        setUser(me)
        setStatus('signedIn')
      } catch {
        setStatus('signedOut')
      }
    })()
  }, [clearSession])

  // Refresh gagal di tengah sesi → keluar.
  useEffect(() => {
    const off = onSessionExpired(clearSession)
    return () => void off()
  }, [clearSession])

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login(email, password)
    if (res.user.role !== 'ADMIN') {
      // Cabut sesi yang baru dibuat; jangan simpan token apa pun.
      void authApi.logout(res.refreshToken).catch(() => undefined)
      throw new ApiError({ code: 'NOT_ADMIN', message: NOT_ADMIN_MESSAGE, status: 403 })
    }
    tokenStore.set(res)
    setUser(res.user)
    setStatus('signedIn')
  }, [])

  const logout = useCallback(async () => {
    const refresh = tokenStore.getRefresh()
    if (refresh) await authApi.logout(refresh).catch(() => undefined)
    clearSession()
  }, [clearSession])

  const reloadUser = useCallback(async () => {
    try {
      setUser(await authApi.me())
    } catch (e) {
      throw toApiError(e)
    }
  }, [])

  const value = useMemo(
    () => ({ status, user, login, logout, reloadUser }),
    [status, user, login, logout, reloadUser],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth harus di dalam <AuthProvider>')
  return v
}
