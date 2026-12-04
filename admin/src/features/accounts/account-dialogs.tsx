import { Copy, KeyRound, Trash2, UserCheck, UserX } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/controls'
import { Field } from '@/components/ui/field'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import type { Role } from '@/features/auth/auth-api'
import { toApiError } from '@/lib/api-error'
import {
  useCreateUser,
  useDeleteUser,
  useResetPassword,
  useSetActive,
  useUpdateUser,
  type AdminUser,
} from './accounts-api'

export interface UserFormState {
  name: string
  email: string
  nimNip: string
  role: Role
  password: string
}
export type UserFormErrors = Partial<Record<'name' | 'email' | 'nimNip' | 'password', string>>

/** Mencerminkan batas skema backend (`POST/PUT /admin/users`). Domain email divalidasi server. */
export function validateUser(f: UserFormState, edit: boolean): UserFormErrors {
  const e: UserFormErrors = {}
  const name = f.name.trim()
  if (name.length < 2) e.name = 'Nama minimal 2 karakter.'
  else if (name.length > 100) e.name = 'Nama maksimal 100 karakter.'
  if (!edit && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Format email tidak valid.'
  const nip = f.nimNip.trim()
  if (nip && (nip.length < 3 || nip.length > 30 || !/^[A-Za-z0-9.-]+$/.test(nip))) e.nimNip = 'NIM/NIP 3–30 karakter: huruf, angka, titik, strip.'
  if (!edit && f.password && (f.password.length < 8 || f.password.length > 72 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)))
    e.password = 'Sandi 8–72 karakter, mengandung huruf dan angka. Kosongkan untuk dibuat otomatis.'
  return e
}

/** Sandi sementara ditampilkan sekali; admin menyampaikannya ke pengguna (email belum ada). */
export function TempPasswordDialog({ user, password, onClose }: { user: Pick<AdminUser, 'name' | 'email'>; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <Modal title="Kata sandi sementara" width={480} onClose={onClose} footer={<Button onClick={onClose}>Selesai</Button>}>
      <div className="space-y-3 text-sm">
        <Alert tone="info">Sandi ini hanya ditampilkan sekali. Sampaikan ke {user.name} ({user.email}); pengguna wajib menggantinya saat masuk.</Alert>
        <div className="flex items-center gap-2">
          <code className="flex-1 select-all rounded-md border border-border bg-bg-subtle px-3.5 py-2.5 font-mono text-base" data-testid="temp-password">
            {password}
          </code>
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(password)
                setCopied(true)
              } catch {
                setCopied(false)
              }
            }}
          >
            <Copy aria-hidden className="size-4" />
            {copied ? 'Tersalin' : 'Salin'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function UserFormDialog({ user, onClose, onTempPassword }: { user: AdminUser | null; onClose: () => void; onTempPassword: (u: Pick<AdminUser, 'name' | 'email'>, pw: string) => void }) {
  const edit = user !== null
  const create = useCreateUser()
  const update = useUpdateUser()
  const toast = useToast()
  const [f, setF] = useState<UserFormState>({ name: user?.name ?? '', email: user?.email ?? '', nimNip: user?.nimNip ?? '', role: user?.role ?? 'STUDENT', password: '' })
  const [errors, setErrors] = useState<UserFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const pending = create.isPending || update.isPending
  const set = <K extends keyof UserFormState>(k: K, v: UserFormState[K]) => setF((s) => ({ ...s, [k]: v }))

  const fail = (raw: unknown) => {
    const e = toApiError(raw)
    const m: UserFormErrors = {}
    for (const k of ['name', 'email', 'nimNip', 'password'] as const) {
      const msg = e.fieldMessage(k)
      if (msg) m[k] = msg
    }
    if (e.code === 'ALREADY_EXISTS') m.email = 'Email atau NIM/NIP sudah terdaftar.'
    if (e.code === 'EMAIL_DOMAIN_NOT_ALLOWED' || e.code === 'ADMIN_EMAIL_DOMAIN') m.email = e.message
    setErrors(m)
    if (Object.keys(m).length === 0) setFormError(e.message)
  }

  const onSubmit = (ev: FormEvent) => {
    ev.preventDefault()
    setFormError(null)
    const errs = validateUser(f, edit)
    setErrors(errs)
    if (Object.keys(errs).length > 0) return
    if (user) {
      update.mutate(
        { id: user.id, name: f.name.trim(), nimNip: f.nimNip.trim() || null, role: f.role },
        {
          onSuccess: () => {
            toast.success('Perubahan akun disimpan.')
            onClose()
          },
          onError: fail,
        },
      )
    } else {
      create.mutate(
        { name: f.name.trim(), email: f.email.trim(), nimNip: f.nimNip.trim() || undefined, role: f.role, password: f.password || undefined },
        {
          onSuccess: (r) => {
            toast.success('Akun ditambahkan.')
            if (r.temporaryPassword) onTempPassword(r.user, r.temporaryPassword)
            else onClose()
          },
          onError: fail,
        },
      )
    }
  }

  return (
    <Modal
      title={edit ? 'Edit akun' : 'Tambah akun'}
      width={560}
      onClose={onClose}
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Batal
          </Button>
          <Button type="submit" form="user-form" loading={pending}>
            {edit ? 'Simpan perubahan' : 'Simpan akun'}
          </Button>
        </>
      }
    >
      <form id="user-form" noValidate onSubmit={onSubmit} className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        <Field label="Nama lengkap" value={f.name} error={errors.name} onChange={(e) => set('name', e.target.value)} data-autofocus />
        <Field label="Email" type="email" value={f.email} error={errors.email} disabled={edit} hint={edit ? 'Email tidak dapat diubah.' : 'Email kampus; admin wajib email staf.'} onChange={(e) => set('email', e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="NIM/NIP (opsional)" value={f.nimNip} error={errors.nimNip} onChange={(e) => set('nimNip', e.target.value)} />
          <Select label="Peran" value={f.role} onChange={(e) => set('role', e.target.value as Role)}>
            <option value="STUDENT">Mahasiswa</option>
            <option value="ADMIN">Admin</option>
          </Select>
        </div>
        {!edit && (
          <Field
            label="Kata sandi awal (opsional)"
            type="password"
            autoComplete="new-password"
            value={f.password}
            error={errors.password}
            hint="Kosong = dibuat otomatis dan ditampilkan sekali. Pengguna wajib menggantinya."
            onChange={(e) => set('password', e.target.value)}
          />
        )}
      </form>
    </Modal>
  )
}

export type ConfirmKind = 'deactivate' | 'activate' | 'reset' | 'delete'

const CONFIRM: Record<ConfirmKind, { title: string; button: string; icon: ReactNode; danger: boolean; body: (u: AdminUser) => ReactNode }> = {
  deactivate: {
    title: 'Nonaktifkan akun?',
    button: 'Nonaktifkan',
    icon: <UserX aria-hidden className="size-4" />,
    danger: true,
    body: (u) => `${u.name} tidak dapat masuk lagi, sesi aktifnya dicabut, dan pemesanan mendatangnya dibatalkan. Dapat diaktifkan kembali.`,
  },
  activate: {
    title: 'Aktifkan akun?',
    button: 'Aktifkan',
    icon: <UserCheck aria-hidden className="size-4" />,
    danger: false,
    body: (u) => `${u.name} dapat masuk kembali.`,
  },
  reset: {
    title: 'Reset kata sandi?',
    button: 'Reset kata sandi',
    icon: <KeyRound aria-hidden className="size-4" />,
    danger: false,
    body: (u) => `Sandi lama ${u.name} dicabut, sesi lain berakhir, dan sandi sementara baru dibuat (ditampilkan sekali).`,
  },
  delete: {
    title: 'Hapus akun?',
    button: 'Hapus akun',
    icon: <Trash2 aria-hidden className="size-4" />,
    danger: true,
    body: (u) => `Akun ${u.name} dihapus (soft delete): email dianonimkan, sesi dicabut, pemesanan mendatang dibatalkan, dan riwayat tetap tersimpan. Aksi dicatat di audit log.`,
  },
}

export function ConfirmUserDialog({ kind, user, onClose, onTempPassword }: { kind: ConfirmKind; user: AdminUser; onClose: () => void; onTempPassword: (u: AdminUser, pw: string) => void }) {
  const setActive = useSetActive()
  const reset = useResetPassword()
  const del = useDeleteUser()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const c = CONFIRM[kind]
  const pending = setActive.isPending || reset.isPending || del.isPending
  const onError = (e: unknown) => setError(toApiError(e).message)
  const cancelled = (n: number) => (n > 0 ? ` ${n} pemesanan mendatang dibatalkan.` : '')

  const run = () => {
    setError(null)
    if (kind === 'reset') {
      reset.mutate(user.id, {
        onSuccess: (r) => onTempPassword(user, r.temporaryPassword),
        onError,
      })
    } else if (kind === 'delete') {
      del.mutate(user.id, {
        onSuccess: (r) => {
          toast.success(`Akun dihapus.${cancelled(r.cancelledReservations)}`)
          onClose()
        },
        onError,
      })
    } else {
      setActive.mutate(
        { id: user.id, isActive: kind === 'activate' },
        {
          onSuccess: (r) => {
            toast.success(kind === 'activate' ? 'Akun diaktifkan.' : `Akun dinonaktifkan.${cancelled(r.cancelledReservations)}`)
            onClose()
          },
          onError,
        },
      )
    }
  }

  return (
    <Modal
      title={c.title}
      width={480}
      onClose={onClose}
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending} data-autofocus>
            Batal
          </Button>
          <Button variant={c.danger ? 'danger' : 'primary'} loading={pending} onClick={run}>
            {c.icon}
            {c.button}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {error && <Alert>{error}</Alert>}
        <p>{c.body(user)}</p>
      </div>
    </Modal>
  )
}
