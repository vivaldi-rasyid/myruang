import { ScrollText } from 'lucide-react'
import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Pagination, Pill, Select, Skeleton } from '@/components/ui/controls'
import { Modal } from '@/components/ui/modal'
import { toApiError } from '@/lib/api-error'
import { formatWib } from '@/lib/format'
import { useAuditLogs, type AuditLog } from './audit-api'

const ACTIONS: Record<string, string> = {
  'room.create': 'Ruangan dibuat',
  'room.update': 'Ruangan diubah',
  'room.delete': 'Ruangan dihapus',
  'room.image_add': 'Foto ruangan ditambah',
  'room.image_remove': 'Foto ruangan dihapus',
  'room.status_override': 'Status ruangan diubah admin',
  'room.status_clear': 'Override status dicabut',
  'user.create': 'Akun dibuat',
  'user.update': 'Akun diubah',
  'user.delete': 'Akun dihapus',
  'user.reset_password': 'Sandi akun direset',
  'user.deactivate': 'Akun dinonaktifkan',
  'user.activate': 'Akun diaktifkan',
  'reservation.cancel': 'Pemesanan dibatalkan admin',
  'report.validate': 'Laporan ditandai valid',
  'report.invalidate': 'Laporan ditandai tidak valid',
  'report.export': 'Laporan diekspor',
  'anomaly.resolve': 'Anomali diselesaikan',
  'calendar.create': 'Kalender dihubungkan',
  'calendar.update': 'Kalender diubah',
  'calendar.delete': 'Kalender dihapus',
  'calendar.mapping': 'Pemetaan kalender diubah',
  'calendar.sync': 'Kalender disinkronkan',
  'auth.login_failed': 'Login gagal',
  'auth.password_changed': 'Sandi diganti',
  'auth.refresh_reuse_detected': 'Pemakaian ulang token terdeteksi',
}
const GROUPS = [
  ['room.', 'Ruangan'],
  ['user.', 'Akun'],
  ['reservation.', 'Pemesanan'],
  ['report.', 'Laporan'],
  ['anomaly.', 'Anomali'],
  ['calendar.', 'Kalender'],
  ['auth.', 'Keamanan / autentikasi'],
] as const

export const actionLabel = (a: string) => ACTIONS[a] ?? a

function Detail({ log, onClose }: { log: AuditLog; onClose: () => void }) {
  const json = (v: unknown) => (v === null || v === undefined ? '—' : JSON.stringify(v, null, 2))
  return (
    <Modal title="Detail audit log" width={640} onClose={onClose} footer={<Button onClick={onClose}>Tutup</Button>}>
      <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-text-secondary">ID log</dt>
        <dd className="break-all font-mono text-xs">{log.id}</dd>
        <dt className="text-text-secondary">Waktu</dt>
        <dd>{formatWib(log.createdAt)}</dd>
        <dt className="text-text-secondary">Admin</dt>
        <dd>{log.actor ? `${log.actor.name} (${log.actor.email})` : 'Sistem / pengguna tidak ada'}</dd>
        <dt className="text-text-secondary">Aktivitas</dt>
        <dd>
          {actionLabel(log.action)} <span className="font-mono text-xs text-text-secondary">({log.action})</span>
        </dd>
        <dt className="text-text-secondary">Objek</dt>
        <dd className="break-all">
          {log.entityType}
          {log.entityId ? ` · ${log.entityId}` : ''}
        </dd>
        <dt className="text-text-secondary">Alamat IP</dt>
        <dd>{log.ip ?? '—'}</dd>
      </dl>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <section>
          <h3 className="mb-1 text-sm font-medium">Sebelum</h3>
          <pre className="max-h-64 overflow-auto rounded-md bg-bg-subtle p-3 text-xs">{json(log.before)}</pre>
        </section>
        <section>
          <h3 className="mb-1 text-sm font-medium">Sesudah</h3>
          <pre className="max-h-64 overflow-auto rounded-md bg-bg-subtle p-3 text-xs">{json(log.after)}</pre>
        </section>
      </div>
    </Modal>
  )
}

/** Audit log (A-4): tabel hanya-baca, filter kelompok aktivitas + rentang tanggal WIB. */
export function AuditPage() {
  const [action, setAction] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<AuditLog | null>(null)
  const list = useAuditLogs({ page, action, from, to })
  const rows = list.data?.data ?? []
  const filtered = action !== '' || from !== '' || to !== ''
  const badRange = from !== '' && to !== '' && from > to
  const on = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <p className="text-text-secondary">Jejak aktivitas admin dan peristiwa keamanan. Catatan bersifat tambah-saja dan tidak dapat diubah.</p>
      <div role="group" aria-label="Filter audit log" className="grid gap-3 rounded-lg border border-border bg-bg p-4 md:grid-cols-3">
        <Select label="Jenis aktivitas" value={action} onChange={(e) => on(setAction)(e.target.value)}>
          <option value="">Semua aktivitas</option>
          {GROUPS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
        <label className="text-sm font-medium">
          Dari tanggal
          <input type="date" value={from} onChange={(e) => on(setFrom)(e.target.value)} className="mt-1.5 block h-11 w-full rounded-md border border-border bg-bg px-3.5 text-base" />
        </label>
        <label className="text-sm font-medium">
          Sampai tanggal
          <input type="date" value={to} onChange={(e) => on(setTo)(e.target.value)} className="mt-1.5 block h-11 w-full rounded-md border border-border bg-bg px-3.5 text-base" />
        </label>
      </div>
      {badRange && <Alert>Tanggal awal harus sebelum atau sama dengan tanggal akhir.</Alert>}

      {list.isError && !list.data ? (
        <div className="space-y-3 rounded-lg border border-border bg-bg p-6">
          <Alert>
            <strong className="block">Audit log gagal dimuat</strong>
            {toApiError(list.error).message}
          </Alert>
          <Button variant="secondary" onClick={() => list.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-bg" aria-busy={list.isFetching}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Daftar audit log</caption>
            <thead className="bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3">Waktu</th>
                <th scope="col" className="px-4 py-3">Admin</th>
                <th scope="col" className="px-4 py-3">Aktivitas</th>
                <th scope="col" className="hidden px-4 py-3 md:table-cell">Objek</th>
                <th scope="col" className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody>
              {list.isPending ? (
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={i} className="border-t border-border" data-testid="skeleton-row">
                    <td colSpan={5} className="px-4 py-3">
                      <Skeleton className="h-6 w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <ScrollText aria-hidden className="size-10 text-text-muted" />
                      <p className="font-heading text-lg font-bold">{filtered ? 'Tidak ada catatan yang cocok' : 'Belum ada catatan audit'}</p>
                      {filtered && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setAction('')
                            setFrom('')
                            setTo('')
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
                rows.map((r) => (
                  <tr key={r.id} className="border-t border-border hover:bg-bg-subtle">
                    <td className="whitespace-nowrap px-4 py-3">{formatWib(r.createdAt)}</td>
                    <td className="px-4 py-3">{r.actor?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <Pill tone={r.action.startsWith('auth.') ? 'warning' : 'neutral'}>{actionLabel(r.action)}</Pill>
                    </td>
                    <td className="hidden px-4 py-3 text-text-secondary md:table-cell">{r.entityType}</td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" className="h-9 px-3 text-sm" onClick={() => setOpen(r)}>
                        Lihat
                        <span className="sr-only"> detail {actionLabel(r.action)} {formatWib(r.createdAt)}</span>
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {list.data && list.data.meta.total > 0 && <Pagination page={list.data.meta.page} totalPages={list.data.meta.totalPages} total={list.data.meta.total} noun="catatan" onPage={setPage} />}
      {open && <Detail log={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
