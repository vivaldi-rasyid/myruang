import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { toApiError } from '@/lib/api-error'
import { tokenStore } from '@/lib/token-store'
import { authApi } from './auth-api'
import { useAuth } from './auth-context'

/** Aturan sama dengan backend (`PasswordSchema`): 8–72 karakter, huruf + angka. */
export function validateNewPassword(v: string): string | undefined {
  if (v.length < 8) return 'Minimal 8 karakter'
  if (v.length > 72) return 'Maksimal 72 karakter'
  if (!/[A-Za-z]/.test(v)) return 'Harus mengandung huruf'
  if (!/\d/.test(v)) return 'Harus mengandung angka'
  return undefined
}

/** Wajib untuk akun dengan sandi sementara (`mustChangePassword`). */
export function ChangePasswordPage() {
  const { user, logout, reloadUser } = useAuth()
  const navigate = useNavigate()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBanner(null)
    const errs = {
      current: current ? undefined : 'Kata sandi saat ini wajib diisi',
      next: validateNewPassword(next),
      confirm: confirm === next ? undefined : 'Konfirmasi tidak sama',
    }
    setErrors(errs)
    if (errs.current || errs.next || errs.confirm) return

    setLoading(true)
    try {
      const pair = await authApi.changePassword(current, next)
      tokenStore.set(pair)
      await reloadUser()
      navigate('/', { replace: true })
    } catch (err) {
      const a = toApiError(err)
      if (a.code === 'WRONG_PASSWORD') setErrors({ current: 'Kata sandi saat ini salah' })
      else if (a.code === 'SAME_PASSWORD') setErrors({ next: 'Kata sandi baru harus berbeda dari yang lama' })
      else setBanner(a.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-bg-subtle p-6">
      <form onSubmit={submit} noValidate className="w-full max-w-md space-y-5 rounded-lg border border-border bg-bg p-8 shadow-sm" aria-labelledby="judul-sandi">
        <div className="space-y-1">
          <h1 id="judul-sandi" className="font-heading text-2xl font-bold">
            Ubah kata sandi
          </h1>
          {user?.mustChangePassword && (
            <p className="text-sm text-text-secondary">
              Anda masuk dengan kata sandi sementara. Buat kata sandi baru untuk melanjutkan.
            </p>
          )}
        </div>
        {banner && <Alert>{banner}</Alert>}
        <Field label="Kata sandi saat ini" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.current} disabled={loading} />
        <Field label="Kata sandi baru" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={errors.next} hint="Minimal 8 karakter, mengandung huruf dan angka." disabled={loading} />
        <Field label="Konfirmasi kata sandi baru" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} disabled={loading} />
        <div className="flex gap-3">
          <Button type="submit" block loading={loading}>
            Simpan
          </Button>
          <Button
            variant="secondary"
            onClick={async () => {
              await logout()
              navigate('/login', { replace: true })
            }}
            disabled={loading}
          >
            Keluar
          </Button>
        </div>
      </form>
    </main>
  )
}
