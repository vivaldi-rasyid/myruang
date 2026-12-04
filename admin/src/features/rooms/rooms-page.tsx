import { Ban, CircleCheck, Clock, DoorOpen, Pencil, Plus, QrCode, Search, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Pagination, Select, Skeleton } from '@/components/ui/controls'
import { cn } from '@/lib/cn'
import { toApiError } from '@/lib/api-error'
import { DeleteRoomDialog } from './delete-room-dialog'
import { QrDialog } from './qr-dialog'
import { RoomFormDialog } from './room-form-dialog'
import { roomLabel, STATUS_LABEL } from './room-utils'
import { useBuildings, useRooms, type AdminRoom, type RoomListParams, type RoomStatus } from './rooms-api'

const SORTS = [
  { v: 'building:asc', label: 'Gedung (A–Z)', sort: 'building', order: 'asc' },
  { v: 'capacity:desc', label: 'Kapasitas terbesar', sort: 'capacity', order: 'desc' },
  { v: 'capacity:asc', label: 'Kapasitas terkecil', sort: 'capacity', order: 'asc' },
  { v: 'floor:asc', label: 'Lantai (rendah–tinggi)', sort: 'floor', order: 'asc' },
  { v: 'createdAt:desc', label: 'Terbaru ditambahkan', sort: 'createdAt', order: 'desc' },
] as const

const STATUS_ICON = { AVAILABLE: CircleCheck, RESERVED: Clock, OCCUPIED: Ban } satisfies Record<RoomStatus, unknown>
const STATUS_STYLE: Record<RoomStatus, string> = {
  AVAILABLE: 'bg-available-bg text-green-800',
  RESERVED: 'bg-reserved-bg text-amber-900',
  OCCUPIED: 'bg-occupied-bg text-red-800',
}

/** Status turunan: selalu ikon + label (tidak hanya warna). */
export function StatusBadge({ status }: { status: RoomStatus }) {
  const Icon = STATUS_ICON[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', STATUS_STYLE[status])}>
      <Icon aria-hidden className="size-3.5" />
      {STATUS_LABEL[status]}
    </span>
  )
}

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

type Dialog =
  | { kind: 'form'; roomId: string | null }
  | { kind: 'delete'; room: AdminRoom }
  | { kind: 'qr'; room: AdminRoom }
  | null

const iconBtn = 'grid size-10 place-items-center rounded-md text-text-secondary hover:bg-bg-subtle hover:text-text'

function Row({ room, onDialog }: { room: AdminRoom; onDialog: (d: Dialog) => void }) {
  const label = roomLabel(room)
  return (
    <tr className="border-t border-border hover:bg-bg-subtle">
      <td className="px-4 py-3">
        <div className="font-medium">
          {room.building.code} {room.number}
        </div>
        {room.name && <div className="text-xs text-text-secondary">{room.name}</div>}
      </td>
      <td className="px-4 py-3">{room.building.name}</td>
      <td className="px-4 py-3">{room.floor}</td>
      <td className="px-4 py-3">{room.capacity}</td>
      <td className="hidden px-4 py-3 text-text-secondary xl:table-cell">
        {room.facilities.length === 0 ? '—' : room.facilities.map((f) => f.name).join(', ')}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {room.isActive ? (
            <StatusBadge status={room.status.status} />
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-subtle px-2.5 py-1 text-xs font-semibold text-text-secondary ring-1 ring-border">
              <Ban aria-hidden className="size-3.5" />
              Nonaktif
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-1">
          <button type="button" className={iconBtn} aria-label={`Kode QR ${label}`} onClick={() => onDialog({ kind: 'qr', room })}>
            <QrCode aria-hidden className="size-5" />
          </button>
          <button type="button" className={iconBtn} aria-label={`Edit ${label}`} onClick={() => onDialog({ kind: 'form', roomId: room.id })}>
            <Pencil aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            className={cn(iconBtn, 'text-red-800 hover:bg-occupied-bg hover:text-red-800')}
            aria-label={`Hapus ${label}`}
            onClick={() => onDialog({ kind: 'delete', room })}
          >
            <Trash2 aria-hidden className="size-5" />
          </button>
        </div>
      </td>
    </tr>
  )
}

/** P007 Kelola Ruangan (FR-A01): daftar, cari/filter/urut, tambah/edit/hapus, QR. */
export function RoomsPage() {
  const [search, setSearch] = useState('')
  const [building, setBuilding] = useState('')
  const [status, setStatus] = useState<RoomListParams['status']>('')
  const [sortKey, setSortKey] = useState<(typeof SORTS)[number]['v']>('building:asc')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog>(null)
  const q = useDebounced(search)
  const buildings = useBuildings()

  const s = SORTS.find((x) => x.v === sortKey) ?? SORTS[0]
  const params: RoomListParams = { page, q, building, status, sort: s.sort, order: s.order }
  const list = useRooms(params)

  // Setiap filter/urutan berubah → kembali ke halaman 1 (di penangan, bukan efek).
  const on = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }

  const rooms = list.data?.data ?? []
  const filtered = q.trim() !== '' || building !== '' || status !== ''
  const reset = () => {
    setSearch('')
    setBuilding('')
    setStatus('')
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary">Kelola data ruangan, fasilitas, foto, dan kode QR check-in.</p>
        <Button onClick={() => setDialog({ kind: 'form', roomId: null })}>
          <Plus aria-hidden className="size-4" />
          Tambah ruangan
        </Button>
      </div>

      <form role="search" aria-label="Cari ruangan" onSubmit={(e) => e.preventDefault()} className="grid gap-3 rounded-lg border border-border bg-bg p-4 md:grid-cols-2 xl:grid-cols-[1fr_200px_160px_220px]">
        <div className="space-y-1.5">
          <label htmlFor="cari-ruangan" className="sr-only">
            Cari ruangan
          </label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
            <input
              id="cari-ruangan"
              type="search"
              value={search}
              onChange={(e) => on(setSearch)(e.target.value)}
              placeholder="Cari nomor, nama, atau gedung"
              className="h-11 w-full rounded-md border border-border bg-bg pl-10 pr-3.5 text-base placeholder:text-text-muted"
            />
          </div>
        </div>
        <Select label="Gedung" hideLabel value={building} onChange={(e) => on(setBuilding)(e.target.value)}>
          <option value="">Semua gedung</option>
          {buildings.data?.map((b) => (
            <option key={b.id} value={b.code}>
              {b.name} ({b.code})
            </option>
          ))}
        </Select>
        <Select label="Status" hideLabel value={status} onChange={(e) => on(setStatus)(e.target.value as RoomListParams['status'])}>
          <option value="">Semua status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </Select>
        <Select label="Urutkan" hideLabel value={sortKey} onChange={(e) => on(setSortKey)(e.target.value as typeof sortKey)}>
          {SORTS.map((o) => (
            <option key={o.v} value={o.v}>
              Urutkan: {o.label}
            </option>
          ))}
        </Select>
      </form>

      {list.isError && !list.data ? (
        <div className="space-y-3 rounded-lg border border-border bg-bg p-6">
          <Alert>
            <strong className="block">Ruangan gagal dimuat</strong>
            {toApiError(list.error).message}
          </Alert>
          <Button variant="secondary" onClick={() => list.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-bg" aria-busy={list.isFetching}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Daftar ruangan</caption>
            <thead className="bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3">Ruangan</th>
                <th scope="col" className="px-4 py-3">Gedung</th>
                <th scope="col" className="px-4 py-3">Lantai</th>
                <th scope="col" className="px-4 py-3">Kapasitas</th>
                <th scope="col" className="hidden px-4 py-3 xl:table-cell">Fasilitas</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.isPending ? (
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={i} className="border-t border-border" data-testid="skeleton-row">
                    <td colSpan={7} className="px-4 py-3">
                      <Skeleton className="h-6 w-full" />
                    </td>
                  </tr>
                ))
              ) : rooms.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <DoorOpen aria-hidden className="size-10 text-text-muted" />
                      <p className="font-heading text-lg font-bold">{filtered ? 'Ruangan tidak ditemukan' : 'Belum ada ruangan'}</p>
                      <p className="text-text-secondary">
                        {filtered ? 'Coba ubah kata kunci atau filter.' : 'Tambahkan ruangan pertama untuk mulai.'}
                      </p>
                      {filtered ? (
                        <Button variant="secondary" onClick={reset}>
                          Reset filter
                        </Button>
                      ) : (
                        <Button onClick={() => setDialog({ kind: 'form', roomId: null })}>
                          <Plus aria-hidden className="size-4" />
                          Tambah ruangan
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                rooms.map((r) => <Row key={r.id} room={r} onDialog={setDialog} />)
              )}
            </tbody>
          </table>
        </div>
      )}

      {list.data && list.data.meta.total > 0 && (
        <Pagination page={list.data.meta.page} totalPages={list.data.meta.totalPages} total={list.data.meta.total} noun="ruangan" onPage={setPage} />
      )}

      {dialog?.kind === 'form' && <RoomFormDialog roomId={dialog.roomId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && <DeleteRoomDialog room={dialog.room} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'qr' && <QrDialog room={dialog.room} onClose={() => setDialog(null)} />}
    </div>
  )
}
