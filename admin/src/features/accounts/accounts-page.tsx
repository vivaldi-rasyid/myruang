import { Ban, CircleCheck, KeyRound, Pencil, Plus, Search, Trash2, UserCheck, UserX, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Pagination, Pill, Select, Skeleton, Tabs } from '@/components/ui/controls'
import { useAuth } from '@/features/auth/auth-context'
import type { Role } from '@/features/auth/auth-api'
import { toApiError } from '@/lib/api-error'
import { formatWib } from '@/lib/format'
import { cn } from '@/lib/cn'
import { ConfirmUserDialog, TempPasswordDialog, UserFormDialog, type ConfirmKind } from './account-dialogs'
import { useUsers, type AdminUser } from './accounts-api'

type Dialog =
  | { kind: 'form'; user: AdminUser | null }
  | { kind: 'confirm'; action: ConfirmKind; user: AdminUser }
  | { kind: 'temp'; user: Pick<AdminUser, 'name' | 'email'>; password: string }
  | null

const iconBtn = 'grid size-10 place-items-center rounded-md text-text-secondary hover:bg-bg-subtle hover:text-text'
const danger = 'text-red-800 hover:bg-occupied-bg hover:text-red-800'

function UserRow({ u, self, onDialog }: { u: AdminUser; self: boolean; onDialog: (d: Dialog) => void }) {
  return (
    <tr className="border-t border-border hover:bg-bg-subtle">
      <td className="px-4 py-3">
        <div className="font-medium">
          {u.name}
          {self && <span className="ml-2 text-xs font-normal text-text-secondary">(Anda)</span>}
        </div>
        <div className="text-xs text-text-secondary">{u.email}</div>
      </td>
      <td className="hidden px-4 py-3 md:table-cell">{u.nimNip ?? '—'}</td>
      <td className="px-4 py-3">
        <Pill tone={u.role === 'ADMIN' ? 'brand' : 'neutral'}>{u.role === 'ADMIN' ? 'Admin' : 'Mahasiswa'}</Pill>
      </td>
      <td className="px-4 py-3">
        {u.isActive ? (
          <Pill tone="success" icon={<CircleCheck aria-hidden className="size-3.5" />}>Aktif</Pill>
        ) : (
          <Pill tone="danger" icon={<Ban aria-hidden className="size-3.5" />}>Nonaktif</Pill>
        )}
      </td>
      <td className="hidden px-4 py-3 text-text-secondary xl:table-cell">{formatWib(u.lastLoginAt)}</td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-1">
          <button type="button" className={iconBtn} aria-label={`Edit ${u.name}`} onClick={() => onDialog({ kind: 'form', user: u })}>
            <Pencil aria-hidden className="size-5" />
          </button>
          <button type="button" className={iconBtn} aria-label={`Reset kata sandi ${u.name}`} onClick={() => onDialog({ kind: 'confirm', action: 'reset', user: u })}>
            <KeyRound aria-hidden className="size-5" />
          </button>
          {/* Backend menolak aksi pada akun sendiri; tombol disembunyikan agar tidak menjebak. */}
          {!self && (
            <>
              {u.isActive ? (
                <button type="button" className={cn(iconBtn, danger)} aria-label={`Nonaktifkan ${u.name}`} onClick={() => onDialog({ kind: 'confirm', action: 'deactivate', user: u })}>
                  <UserX aria-hidden className="size-5" />
                </button>
              ) : (
                <button type="button" className={iconBtn} aria-label={`Aktifkan ${u.name}`} onClick={() => onDialog({ kind: 'confirm', action: 'activate', user: u })}>
                  <UserCheck aria-hidden className="size-5" />
                </button>
              )}
              <button type="button" className={cn(iconBtn, danger)} aria-label={`Hapus ${u.name}`} onClick={() => onDialog({ kind: 'confirm', action: 'delete', user: u })}>
                <Trash2 aria-hidden className="size-5" />
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  )
}

/** P009 Manajemen Akun (FR-A03). */
export function AccountsPage() {
  const { user: me } = useAuth()
  const [role, setRole] = useState<Role | ''>('')
  const [status, setStatus] = useState<'active' | 'inactive' | ''>('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog>(null)

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300)
    return () => clearTimeout(t)
  }, [search])

  const list = useUsers({ page, q, role, status })
  const rows = list.data?.data ?? []
  const filtered = q.trim() !== '' || status !== ''
  const on = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }
  const close = () => setDialog(null)
  const showTemp = (user: Pick<AdminUser, 'name' | 'email'>, password: string) => setDialog({ kind: 'temp', user, password })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary">Kelola akun mahasiswa dan admin. Akun dibuat oleh admin (tanpa pendaftaran mandiri).</p>
        <Button onClick={() => setDialog({ kind: 'form', user: null })}>
          <Plus aria-hidden className="size-4" />
          Tambah akun
        </Button>
      </div>

      <Tabs
        label="Peran"
        value={role}
        onChange={on(setRole)}
        items={[
          { value: '', label: 'Semua' },
          { value: 'STUDENT', label: 'Mahasiswa' },
          { value: 'ADMIN', label: 'Admin' },
        ]}
      />

      <div role="search" aria-label="Cari akun" className="grid gap-3 rounded-lg border border-border bg-bg p-4 md:grid-cols-[1fr_200px]">
        <div className="relative">
          <label htmlFor="cari-akun" className="sr-only">
            Cari akun
          </label>
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <input
            id="cari-akun"
            type="search"
            value={search}
            onChange={(e) => on(setSearch)(e.target.value)}
            placeholder="Cari nama, email, atau NIM/NIP"
            className="h-11 w-full rounded-md border border-border bg-bg pl-10 pr-3.5 text-base placeholder:text-text-muted"
          />
        </div>
        <Select label="Status akun" hideLabel value={status} onChange={(e) => on(setStatus)(e.target.value as typeof status)}>
          <option value="">Semua status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </Select>
      </div>

      {list.isError && !list.data ? (
        <div className="space-y-3 rounded-lg border border-border bg-bg p-6">
          <Alert>
            <strong className="block">Akun gagal dimuat</strong>
            {toApiError(list.error).message}
          </Alert>
          <Button variant="secondary" onClick={() => list.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-bg" aria-busy={list.isFetching}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Daftar akun</caption>
            <thead className="bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3">Pengguna</th>
                <th scope="col" className="hidden px-4 py-3 md:table-cell">NIM/NIP</th>
                <th scope="col" className="px-4 py-3">Peran</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="hidden px-4 py-3 xl:table-cell">Terakhir masuk</th>
                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.isPending ? (
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={i} className="border-t border-border" data-testid="skeleton-row">
                    <td colSpan={6} className="px-4 py-3">
                      <Skeleton className="h-6 w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <Users aria-hidden className="size-10 text-text-muted" />
                      <p className="font-heading text-lg font-bold">{filtered ? 'Akun tidak ditemukan' : 'Belum ada akun'}</p>
                      {filtered && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setSearch('')
                            setQ('')
                            setStatus('')
                            setPage(1)
                          }}
                        >
                          Reset filter
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((u) => <UserRow key={u.id} u={u} self={u.id === me?.id} onDialog={setDialog} />)
              )}
            </tbody>
          </table>
        </div>
      )}

      {list.data && list.data.meta.total > 0 && (
        <Pagination page={list.data.meta.page} totalPages={list.data.meta.totalPages} total={list.data.meta.total} noun="akun" onPage={setPage} />
      )}

      {dialog?.kind === 'form' && <UserFormDialog user={dialog.user} onClose={close} onTempPassword={showTemp} />}
      {dialog?.kind === 'confirm' && <ConfirmUserDialog kind={dialog.action} user={dialog.user} onClose={close} onTempPassword={showTemp} />}
      {dialog?.kind === 'temp' && <TempPasswordDialog user={dialog.user} password={dialog.password} onClose={close} />}
    </div>
  )
}
