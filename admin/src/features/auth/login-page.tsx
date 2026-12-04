import { CircleCheck, Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { BrandLogo } from "@/components/ui/brand-logo"
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { toApiError } from '@/lib/api-error'
import { useAuth } from './auth-context'

const POINTS = [
  'Status ruangan real-time dari mahasiswa, kalender, dan admin',
  'Moderasi laporan ketidaksesuaian dengan foto bukti',
  'Laporan pemanfaatan dengan ekspor Excel dan CSV',
]

export function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string>()
  const [passwordError, setPasswordError] = useState<string>()

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBanner(null)
    const eErr = !email.trim() ? 'Email wajib diisi' : !email.includes('@') ? 'Format email tidak valid' : undefined
    const pErr = !password ? 'Kata sandi wajib diisi' : undefined
    setEmailError(eErr)
    setPasswordError(pErr)
    if (eErr || pErr) return

    setLoading(true)
    try {
      await login(email, password)
      // GuestOnly mengalihkan otomatis saat sesi terbentuk.
    } catch (err) {
      const a = toApiError(err)
      switch (a.code) {
        case 'INVALID_CREDENTIALS':
          setBanner('Email atau kata sandi tidak sesuai. Periksa lagi lalu coba kembali.')
          break
        case 'RATE_LIMITED':
          setBanner('Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.')
          break
        case 'ACCOUNT_DISABLED':
          setBanner('Akun Anda dinonaktifkan. Hubungi admin lain.')
          break
        case 'VALIDATION_ERROR':
          setEmailError(a.fieldMessage('email'))
          setPasswordError(a.fieldMessage('password'))
          if (!a.fieldMessage('email') && !a.fieldMessage('password')) setBanner(a.message)
          break
        default:
          setBanner(a.message)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
      <section className="hidden flex-col justify-between bg-brand p-10 text-white lg:flex" aria-label="Tentang MyRuang">
        <BrandLogo tone="onBrand" size={40} />
        <div className="max-w-md space-y-5">
          <h2 className="font-heading text-3xl font-bold leading-tight">Kelola ruangan kampus dalam satu dashboard.</h2>
          <p className="text-white/85">
            Pantau status real-time, moderasi laporan mahasiswa, dan lihat pemanfaatan ruangan Telkom University.
          </p>
          <ul className="space-y-2.5 text-sm">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-2.5">
                <CircleCheck aria-hidden className="size-5 shrink-0" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/80">© 2026 MyRuang · Telkom University</p>
      </section>

      <main className="flex items-center justify-center p-6">
        <form onSubmit={submit} noValidate className="w-full max-w-sm space-y-5" aria-labelledby="judul-masuk">
          <div className="space-y-1">
            <h1 id="judul-masuk" className="font-heading text-2xl font-bold">
              Masuk sebagai admin
            </h1>
            <p className="text-sm text-text-secondary">Gunakan email kampus dan kata sandi akun admin Anda.</p>
          </div>

          {banner && <Alert>{banner}</Alert>}

          <Field
            label="Email kampus"
            type="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setEmailError(undefined)
            }}
            error={emailError}
            disabled={loading}
          />
          <Field
            label="Kata sandi"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setPasswordError(undefined)
            }}
            error={passwordError}
            disabled={loading}
            trailing={
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="grid size-10 place-items-center rounded-md text-text-muted hover:text-text"
              >
                {show ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
              </button>
            }
          />

          <Button type="submit" block loading={loading}>
            Masuk
          </Button>

          <p className="text-xs text-text-secondary">
            Lupa kata sandi? Minta admin lain mereset akun Anda. Halaman ini khusus akun dengan peran Admin; mahasiswa
            menggunakan aplikasi MyRuang di ponsel.
          </p>
        </form>
      </main>
    </div>
  )
}
