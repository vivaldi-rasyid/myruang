import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { FullPageSpinner } from '@/components/ui/spinner'
import { useAuth } from './auth-context'

/** Hanya untuk pengguna yang sudah masuk sebagai ADMIN. */
export function RequireAdmin() {
  const { status, user } = useAuth()
  const loc = useLocation()

  if (status === 'loading') return <FullPageSpinner label="Memuat sesi…" />
  if (status === 'signedOut' || !user) {
    return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  }
  // Sandi sementara dari admin lain: wajib diganti sebelum memakai dashboard.
  if (user.mustChangePassword && loc.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />
  }
  return <Outlet />
}

/** Halaman tamu (login): pengguna yang sudah masuk dialihkan ke dashboard. */
export function GuestOnly() {
  const { status, user } = useAuth()
  const loc = useLocation()
  if (status === 'loading') return <FullPageSpinner label="Memuat sesi…" />
  if (status === 'signedIn' && user) {
    const from = (loc.state as { from?: string } | null)?.from
    return <Navigate to={user.mustChangePassword ? '/change-password' : (from ?? '/')} replace />
  }
  return <Outlet />
}
