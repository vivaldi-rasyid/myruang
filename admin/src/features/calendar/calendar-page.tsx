import { Ban, CalendarDays, CircleAlert, CircleCheck, Link2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Pill, Select, Skeleton } from '@/components/ui/controls'
import { Field } from '@/components/ui/field'
import { Modal } from '@/components/ui/modal'
import { Spinner } from '@/components/ui/spinner'
import { useToast } from '@/components/ui/toast'
import { roomLabel } from '@/features/rooms/room-utils'
import { useQuery } from '@tanstack/react-query'
import { roomsApi } from '@/features/rooms/rooms-api'
import { toApiError } from '@/lib/api-error'
import { formatWib } from '@/lib/format'
import {
  useCalendars,
  useCreateCalendar,
  useDeleteCalendar,
  useSetMappings,
  useSyncCalendar,
  useUpdateCalendar,
  type CalendarSource,
  type SyncStatus,
} from './calendar-api'

const INTERVALS = [15, 30, 60, 180, 360, 1440]
const intervalLabel = (m: number) => (m < 60 ? `${m} menit` : m === 1440 ? '1 hari' : `${m / 60} jam`)

const STATUS: Record<SyncStatus, { label: string; tone: 'success' | 'danger' | 'neutral' | 'brand'; icon: typeof CircleCheck }> = {
  OK: { label: 'Tersinkron', tone: 'success', icon: CircleCheck },
  SYNCING: { label: 'Menyinkronkan', tone: 'brand', icon: RefreshCw },
  FAILED: { label: 'Gagal sinkron', tone: 'danger', icon: CircleAlert },
  DISABLED: { label: 'Nonaktif', tone: 'neutral', icon: Ban },
}

export function SyncPill({ status }: { status: SyncStatus }) {
  const s = STATUS[status]
  const Icon = s.icon
  return (
    <Pill tone={s.tone} icon={<Icon aria-hidden className={status === 'SYNCING' ? 'size-3.5 animate-spin' : 'size-3.5'} />}>
      {s.label}
    </Pill>
  )
}

/** Semua ruangan aktif (maks 100 — batas pageSize API) untuk pemetaan. */
const useAllRooms = () =>
  useQuery({
    queryKey: ['admin', 'rooms', 'all-for-mapping'],
    queryFn: () => roomsApi.list({ page: 1, pageSize: 100, sort: 'building', order: 'asc', status: 'active' }),
    staleTime: 60_000,
  })

function CalendarFormDialog({ cal, onClose }: { cal: CalendarSource | null; onClose: () => void }) {
  const edit = cal !== null
  const create = useCreateCalendar()
  const update = useUpdateCalendar()
  const toast = useToast()
  const [provider, setProvider] = useState<'GOOGLE' | 'MOCK'>(cal?.provider ?? 'MOCK')
  const [name, setName] = useState(cal?.name ?? '')
  const [externalId, setExternalId] = useState(cal?.externalId ?? '')
  const [email, setEmail] = useState(cal?.accountEmail ?? '')
  const [token, setToken] = useState('')
  const [interval, setInterval] = useState(cal?.syncIntervalMin ?? 15)
  const [enabled, setEnabled] = useState(cal?.syncEnabled ?? true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const pending = create.isPending || update.isPending
  const google = (cal?.provider ?? provider) === 'GOOGLE'

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setFormError(null)
    const e: Record<string, string> = {}
    if (name.trim().length < 2) e.name = 'Nama minimal 2 karakter.'
    if (!edit && !externalId.trim()) e.externalId = provider === 'GOOGLE' ? 'ID kalender wajib diisi.' : 'Nama kalender tiruan wajib diisi.'
    if (token && token.length < 10) e.token = 'Refresh token terlalu pendek.'
    if (!edit && provider === 'GOOGLE' && !token) e.token = 'Refresh token wajib untuk Google Calendar.'
    setErrors(e)
    if (Object.keys(e).length) return
    const fail = (raw: unknown) => {
      const err = toApiError(raw)
      const m: Record<string, string> = {}
      for (const k of ['name', 'externalId', 'refreshToken', 'syncIntervalMin']) {
        const msg = err.fieldMessage(k)
        if (msg) m[k === 'refreshToken' ? 'token' : k] = msg
      }
      setErrors(m)
      if (!Object.keys(m).length) setFormError(err.message)
    }
    if (cal) {
      update.mutate(
        { id: cal.id, name: name.trim(), syncEnabled: enabled, syncIntervalMin: interval, ...(token ? { refreshToken: token } : {}) },
        { onSuccess: () => (toast.success('Pengaturan kalender disimpan.'), onClose()), onError: fail },
      )
    } else {
      create.mutate(
        { provider, externalId: externalId.trim(), name: name.trim(), accountEmail: email.trim() || undefined, refreshToken: token || undefined, syncIntervalMin: interval, roomIds: [] },
        { onSuccess: () => (toast.success('Kalender ditambahkan. Petakan ke ruangan lalu sinkronkan.'), onClose()), onError: fail },
      )
    }
  }

  return (
    <Modal
      title={edit ? 'Pengaturan kalender' : 'Hubungkan kalender'}
      width={560}
      onClose={onClose}
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Batal
          </Button>
          <Button type="submit" form="cal-form" loading={pending}>
            {edit ? 'Simpan' : 'Hubungkan'}
          </Button>
        </>
      }
    >
      <form id="cal-form" noValidate onSubmit={submit} className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        {!edit && (
          <Select label="Sumber kalender" value={provider} onChange={(e) => setProvider(e.target.value as 'GOOGLE' | 'MOCK')} data-autofocus>
            <option value="MOCK">Kalender tiruan (demo / pengembangan)</option>
            <option value="GOOGLE">Google Calendar</option>
          </Select>
        )}
        <Field label="Nama kalender" value={name} error={errors.name} onChange={(e) => setName(e.target.value)} />
        {!edit && (
          <Field
            label={provider === 'GOOGLE' ? 'ID kalender Google' : 'Nama kalender tiruan'}
            value={externalId}
            error={errors.externalId}
            hint={provider === 'GOOGLE' ? 'Mis. alamat kalender: jadwal@group.calendar.google.com' : 'Bebas; menghasilkan jadwal kuliah contoh Senin–Jumat.'}
            onChange={(e) => setExternalId(e.target.value)}
          />
        )}
        {google && (
          <>
            {!edit && <Field label="Email akun Google (opsional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
            <Field
              label={edit ? 'Refresh token baru (opsional)' : 'Refresh token OAuth'}
              type="password"
              autoComplete="off"
              value={token}
              error={errors.token}
              hint="Disimpan terenkripsi; tidak pernah ditampilkan lagi. Hanya izin baca kalender."
              onChange={(e) => setToken(e.target.value)}
            />
          </>
        )}
        <Select label="Interval sinkronisasi" value={interval} onChange={(e) => setInterval(Number(e.target.value))}>
          {[...new Set([...INTERVALS, interval])].sort((a, b) => a - b).map((m) => (
            <option key={m} value={m}>
              Setiap {intervalLabel(m)}
            </option>
          ))}
        </Select>
        {edit && (
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 size-4 accent-brand" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span className="text-sm">
              <span className="font-medium">Sinkronisasi aktif</span>
              <span className="block text-text-secondary">Bila mati, jadwal tidak diperbarui otomatis.</span>
            </span>
          </label>
        )}
      </form>
    </Modal>
  )
}

function MappingDialog({ cal, onClose }: { cal: CalendarSource; onClose: () => void }) {
  const rooms = useAllRooms()
  const save = useSetMappings()
  const toast = useToast()
  const [sel, setSel] = useState<Set<string>>(() => new Set(cal.rooms.map((r) => r.id)))
  const [error, setError] = useState<string | null>(null)
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  return (
    <Modal
      title={`Pemetaan ruangan — ${cal.name}`}
      width={560}
      onClose={onClose}
      dismissible={!save.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Batal
          </Button>
          <Button
            loading={save.isPending}
            onClick={() =>
              save.mutate(
                { id: cal.id, roomIds: [...sel] },
                { onSuccess: () => (toast.success('Pemetaan disimpan.'), onClose()), onError: (e) => setError(toApiError(e).message) },
              )
            }
          >
            Simpan pemetaan
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">Acara di kalender ini akan memblokir pemesanan dan menandai ruangan terpilih sebagai Dipesan. Ruangan yang dilepas akan kehilangan acaranya.</p>
        {error && <Alert>{error}</Alert>}
        {rooms.isPending ? (
          <Spinner className="size-5" />
        ) : rooms.isError ? (
          <Alert>{toApiError(rooms.error).message}</Alert>
        ) : (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {rooms.data.data.map((r) => (
              <li key={r.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-bg-subtle">
                  <input type="checkbox" className="size-4 accent-brand" checked={sel.has(r.id)} onChange={() => toggle(r.id)} />
                  {roomLabel(r)}
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-text-secondary">{sel.size} ruangan dipilih.</p>
      </div>
    </Modal>
  )
}

function DeleteDialog({ cal, onClose }: { cal: CalendarSource; onClose: () => void }) {
  const del = useDeleteCalendar()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal
      title="Hapus kalender?"
      width={480}
      onClose={onClose}
      dismissible={!del.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={del.isPending} data-autofocus>
            Batal
          </Button>
          <Button
            variant="danger"
            loading={del.isPending}
            onClick={() => del.mutate(cal.id, { onSuccess: () => (toast.success('Kalender dihapus.'), onClose()), onError: (e) => setError(toApiError(e).message) })}
          >
            <Trash2 aria-hidden className="size-4" />
            Hapus kalender
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {error && <Alert>{error}</Alert>}
        <p>
          Kalender <strong>{cal.name}</strong> beserta {cal.eventCount} acara hasil sinkronnya akan dihapus dari MyRuang (kalender di Google tidak berubah). Aksi dicatat di audit log.
        </p>
      </div>
    </Modal>
  )
}

type Dialog = { kind: 'form'; cal: CalendarSource | null } | { kind: 'map'; cal: CalendarSource } | { kind: 'delete'; cal: CalendarSource } | null

function CalendarCard({ cal, onDialog }: { cal: CalendarSource; onDialog: (d: Dialog) => void }) {
  const sync = useSyncCalendar()
  const toast = useToast()
  return (
    <li className="space-y-3 rounded-lg border border-border bg-bg p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-base font-bold">{cal.name}</h3>
          <p className="text-sm text-text-secondary">
            {cal.provider === 'GOOGLE' ? 'Google Calendar' : 'Kalender tiruan (demo)'}
            {cal.accountEmail ? ` · ${cal.accountEmail}` : ''} · tiap {intervalLabel(cal.syncIntervalMin)}
          </p>
        </div>
        <SyncPill status={cal.syncStatus} />
      </div>
      {cal.syncStatus === 'FAILED' && (
        <Alert>
          <strong className="block">Sinkronisasi terakhir gagal</strong>
          {cal.lastError ?? 'Penyebab tidak diketahui.'} Jadwal lama tetap dipakai; mahasiswa melihat peringatan data lama.
        </Alert>
      )}
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-text-secondary">Sinkron terakhir</dt>
          <dd>{formatWib(cal.lastSyncAt)}</dd>
        </div>
        <div>
          <dt className="text-text-secondary">Jumlah acara</dt>
          <dd>{cal.eventCount}</dd>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="text-text-secondary">Ruangan terpetakan</dt>
          <dd>{cal.rooms.length === 0 ? 'Belum ada' : cal.rooms.map((r) => `${r.buildingCode} ${r.number}`).join(', ')}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          className="h-10 px-4 text-sm"
          loading={sync.isPending || cal.syncStatus === 'SYNCING'}
          disabled={!cal.syncEnabled}
          onClick={() =>
            sync.mutate(cal.id, {
              onSuccess: (r) =>
                r.ok ? toast.success(`Sinkron selesai: ${r.events} acara.`) : toast.error(r.error ?? (r.skipped === 'BUSY' ? 'Sinkronisasi sedang berjalan.' : 'Sinkronisasi dilewati.')),
              onError: (e) => toast.error(toApiError(e).message),
            })
          }
        >
          <RefreshCw aria-hidden className="size-4" />
          Sinkronkan sekarang
          <span className="sr-only"> {cal.name}</span>
        </Button>
        <Button variant="secondary" className="h-10 px-4 text-sm" onClick={() => onDialog({ kind: 'map', cal })}>
          <Link2 aria-hidden className="size-4" />
          Pemetaan ruangan
          <span className="sr-only"> {cal.name}</span>
        </Button>
        <Button variant="secondary" className="h-10 px-4 text-sm" onClick={() => onDialog({ kind: 'form', cal })}>
          <Pencil aria-hidden className="size-4" />
          Pengaturan
          <span className="sr-only"> {cal.name}</span>
        </Button>
        <Button variant="danger" className="h-10 px-4 text-sm" onClick={() => onDialog({ kind: 'delete', cal })}>
          <Trash2 aria-hidden className="size-4" />
          Hapus
          <span className="sr-only"> {cal.name}</span>
        </Button>
      </div>
    </li>
  )
}

/** Pengaturan Kalender (FR-U06 sisi admin, A-17): sumber kalender, pemetaan ke ruangan, sinkronisasi. */
export function CalendarPage() {
  const list = useCalendars()
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary">Hubungkan kalender jadwal kuliah agar ruangan terjadwal otomatis berstatus Dipesan. Izin hanya baca.</p>
        <Button onClick={() => setDialog({ kind: 'form', cal: null })}>
          <Plus aria-hidden className="size-4" />
          Hubungkan kalender
        </Button>
      </div>
      {list.isError ? (
        <div className="space-y-3 rounded-lg border border-border bg-bg p-6">
          <Alert>
            <strong className="block">Kalender gagal dimuat</strong>
            {toApiError(list.error).message}
          </Alert>
          <Button variant="secondary" onClick={() => list.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : list.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : list.data.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-bg p-10 text-center">
          <CalendarDays aria-hidden className="size-10 text-text-muted" />
          <p className="font-heading text-lg font-bold">Belum ada kalender terhubung</p>
          <p className="text-text-secondary">Tanpa kalender, status ruangan hanya dari check-in, pemesanan, dan laporan.</p>
          <Button onClick={() => setDialog({ kind: 'form', cal: null })}>Hubungkan kalender</Button>
        </div>
      ) : (
        <ul className="space-y-4" aria-label="Daftar kalender">
          {list.data.map((c) => (
            <CalendarCard key={c.id} cal={c} onDialog={setDialog} />
          ))}
        </ul>
      )}
      {dialog?.kind === 'form' && <CalendarFormDialog cal={dialog.cal} onClose={close} />}
      {dialog?.kind === 'map' && <MappingDialog cal={dialog.cal} onClose={close} />}
      {dialog?.kind === 'delete' && <DeleteDialog cal={dialog.cal} onClose={close} />}
    </div>
  )
}
