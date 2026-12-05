import { Ban, CircleCheck, Clock, Flag, Search, ShieldAlert, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Pagination, Pill, Select, Skeleton, Tabs, Textarea } from '@/components/ui/controls'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import { toApiError } from '@/lib/api-error'
import { assetUrl } from '@/lib/env'
import { formatWib } from '@/lib/format'
import { cn } from '@/lib/cn'
import {
  useAnomalies,
  useModeration,
  useResolveAnomaly,
  useReview,
  type Anomaly,
  type AnomalyType,
  type Report,
  type ReportCategory,
  type RoomStatusName,
} from './moderation-api'

export const CATEGORY_LABEL: Record<ReportCategory, string> = {
  STATUS_MISMATCH: 'Status tidak sesuai',
  FACILITY_DAMAGE: 'Fasilitas rusak',
  CLEANLINESS: 'Kebersihan',
  OTHER: 'Lainnya',
}
const STATUS_LABEL: Record<RoomStatusName, string> = { AVAILABLE: 'Tersedia', RESERVED: 'Dipesan', OCCUPIED: 'Terisi' }
const ANOMALY_LABEL: Record<AnomalyType, string> = {
  LONG_DURATION: 'Durasi terlalu lama',
  SHORT_DURATION: 'Durasi terlalu singkat',
  OVER_LIMIT: 'Melebihi batas durasi',
  STATUS_FLAPPING: 'Status berganti-ganti',
}

const roomText = (r: Report['room']) => `${r.building.code} ${r.number}${r.name ? ` — ${r.name}` : ''}`

function ReviewPill({ status }: { status: Report['status'] }) {
  if (status === 'VALID') return <Pill tone="success" icon={<CircleCheck aria-hidden className="size-3.5" />}>Valid</Pill>
  if (status === 'INVALID') return <Pill tone="danger" icon={<Ban aria-hidden className="size-3.5" />}>Tidak valid</Pill>
  return <Pill tone="warning" icon={<Clock aria-hidden className="size-3.5" />}>Menunggu</Pill>
}

function RejectDialog({ report, onClose, onDone }: { report: Report; onClose: () => void; onDone: () => void }) {
  const review = useReview()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const submit = () => {
    if (reason.trim().length < 3) return setError('Alasan wajib diisi (minimal 3 karakter).')
    setError(null)
    review.mutate(
      { id: report.id, kind: 'invalid', text: reason },
      {
        onSuccess: () => {
          toast.success(`Laporan ${report.code} ditandai tidak valid.`)
          onDone()
        },
        onError: (e) => setError(toApiError(e).message),
      },
    )
  }
  return (
    <Modal
      title="Tandai laporan tidak valid"
      width={520}
      onClose={onClose}
      dismissible={!review.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={review.isPending}>
            Batal
          </Button>
          <Button variant="danger" loading={review.isPending} onClick={submit}>
            <ThumbsDown aria-hidden className="size-4" />
            Tandai tidak valid
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">Alasan ini akan dikirim kepada pelapor ({report.author.name}).</p>
        <Textarea label="Alasan penolakan" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} error={error ?? undefined} data-autofocus />
      </div>
    </Modal>
  )
}

/** Foto bukti; bila berkas hilang/tak terbaca tampil pesan (bukan ikon gambar rusak). */
function EvidencePhoto({ url, code }: { url: string; code: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <p className="rounded-md bg-bg-subtle px-3 py-2 text-sm text-text-secondary">Foto bukti tidak dapat dimuat.</p>
  return <img src={assetUrl(url)} alt={`Foto bukti laporan ${code}`} onError={() => setFailed(true)} className="max-h-64 w-full rounded-md border border-border object-cover" />
}

function DetailPanel({ report, onReviewed }: { report: Report; onReviewed: () => void }) {
  const review = useReview()
  const toast = useToast()
  const [note, setNote] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const pending = report.status === 'PENDING'

  const markValid = () =>
    review.mutate(
      { id: report.id, kind: 'valid', text: note },
      {
        onSuccess: (r) => {
          toast.success(r.statusApplied ? `Laporan ${report.code} valid. Status ruangan dikoreksi.` : `Laporan ${report.code} ditandai valid.`)
          onReviewed()
        },
        onError: (e) => toast.error(toApiError(e).message),
      },
    )

  return (
    <section aria-label={`Detail laporan ${report.code}`} className="space-y-4 rounded-lg border border-border bg-bg p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-lg font-bold">{report.code}</h3>
          <p className="text-sm text-text-secondary">{CATEGORY_LABEL[report.category]}</p>
        </div>
        <ReviewPill status={report.status} />
      </div>
      {report.photoUrl ? (
        <EvidencePhoto key={report.id} url={report.photoUrl} code={report.code} />
      ) : (
        <p className="rounded-md bg-bg-subtle px-3 py-2 text-sm text-text-secondary">Tidak ada foto bukti.</p>
      )}
      <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-text-secondary">Ruangan</dt>
        <dd className="font-medium">{roomText(report.room)}</dd>
        <dt className="text-text-secondary">Pelapor</dt>
        <dd>
          {report.author.name}
          {report.author.nimNip ? ` (${report.author.nimNip})` : ''}
        </dd>
        <dt className="text-text-secondary">Dilaporkan</dt>
        <dd>{formatWib(report.createdAt)}</dd>
        {report.category === 'STATUS_MISMATCH' && (
          <>
            <dt className="text-text-secondary">Status menurut pelapor</dt>
            <dd>{STATUS_LABEL[report.claimedStatus]}</dd>
          </>
        )}
        <dt className="text-text-secondary">Deskripsi</dt>
        <dd>{report.description || '—'}</dd>
        {!pending && (
          <>
            <dt className="text-text-secondary">Ditinjau</dt>
            <dd>
              {report.reviewedBy?.name ?? '—'} · {formatWib(report.reviewedAt)}
            </dd>
            <dt className="text-text-secondary">Catatan admin</dt>
            <dd>{report.adminNote || '—'}</dd>
          </>
        )}
      </dl>
      {pending && (
        <div className="space-y-3 border-t border-border pt-4">
          <Textarea label="Catatan admin (opsional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="danger" disabled={review.isPending} onClick={() => setRejecting(true)}>
              <ThumbsDown aria-hidden className="size-4" />
              Tidak valid
            </Button>
            <Button loading={review.isPending} onClick={markValid}>
              <ThumbsUp aria-hidden className="size-4" />
              Valid
            </Button>
          </div>
        </div>
      )}
      {rejecting && (
        <RejectDialog
          report={report}
          onClose={() => setRejecting(false)}
          onDone={() => {
            setRejecting(false)
            onReviewed()
          }}
        />
      )}
    </section>
  )
}

function ReportsTab({ tab }: { tab: 'pending' | 'history' }) {
  const [category, setCategory] = useState<ReportCategory | ''>('')
  const [status, setStatus] = useState<'VALID' | 'INVALID' | ''>('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300)
    return () => clearTimeout(t)
  }, [search])

  const list = useModeration({ tab, category, status, q, page })
  const rows = list.data?.data ?? []
  const current = rows.find((r) => r.id === selected) ?? null
  const filtered = category !== '' || status !== '' || q.trim() !== ''
  const on = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-lg border border-border bg-bg p-4 md:grid-cols-2 xl:grid-cols-[1fr_200px_160px]" role="search" aria-label="Cari laporan">
        <div className="relative">
          <label htmlFor="cari-laporan" className="sr-only">
            Cari laporan
          </label>
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <input
            id="cari-laporan"
            type="search"
            value={search}
            onChange={(e) => on(setSearch)(e.target.value)}
            placeholder="Cari kode, pelapor, atau ruangan"
            className="h-11 w-full rounded-md border border-border bg-bg pl-10 pr-3.5 text-base placeholder:text-text-muted"
          />
        </div>
        <Select label="Kategori" hideLabel value={category} onChange={(e) => on(setCategory)(e.target.value as ReportCategory | '')}>
          <option value="">Semua kategori</option>
          {(Object.keys(CATEGORY_LABEL) as ReportCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
        {tab === 'history' && (
          <Select label="Hasil tinjauan" hideLabel value={status} onChange={(e) => on(setStatus)(e.target.value as 'VALID' | 'INVALID' | '')}>
            <option value="">Semua hasil</option>
            <option value="VALID">Valid</option>
            <option value="INVALID">Tidak valid</option>
          </Select>
        )}
      </div>

      {list.isError && !list.data ? (
        <div className="space-y-3 rounded-lg border border-border bg-bg p-6">
          <Alert>
            <strong className="block">Laporan gagal dimuat</strong>
            {toApiError(list.error).message}
          </Alert>
          <Button variant="secondary" onClick={() => list.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[1fr_420px]">
          <div className="space-y-3">
            <ul aria-label="Daftar laporan" aria-busy={list.isFetching} className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-bg">
              {list.isPending ? (
                Array.from({ length: 5 }, (_, i) => (
                  <li key={i} className="p-4" data-testid="skeleton-row">
                    <Skeleton className="h-10 w-full" />
                  </li>
                ))
              ) : rows.length === 0 ? (
                <li className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                  <Flag aria-hidden className="size-10 text-text-muted" />
                  <p className="font-heading text-lg font-bold">
                    {filtered ? 'Laporan tidak ditemukan' : tab === 'pending' ? 'Semua laporan sudah ditinjau' : 'Belum ada riwayat tinjauan'}
                  </p>
                  {filtered && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setCategory('')
                        setStatus('')
                        setSearch('')
                        setQ('')
                        setPage(1)
                      }}
                    >
                      Reset filter
                    </Button>
                  )}
                </li>
              ) : (
                rows.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      aria-pressed={r.id === current?.id}
                      onClick={() => setSelected(r.id)}
                      className={cn('flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg-subtle', r.id === current?.id && 'bg-brand-subtle')}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {r.code} · {roomText(r.room)}
                        </span>
                        <span className="block truncate text-xs text-text-secondary">
                          {CATEGORY_LABEL[r.category]} · {r.author.name} · {formatWib(r.createdAt)}
                        </span>
                      </span>
                      <ReviewPill status={r.status} />
                    </button>
                  </li>
                ))
              )}
            </ul>
            {list.data && list.data.meta.total > 0 && (
              <Pagination page={list.data.meta.page} totalPages={list.data.meta.totalPages} total={list.data.meta.total} noun="laporan" onPage={setPage} />
            )}
          </div>
          {current ? (
            <DetailPanel key={current.id} report={current} onReviewed={() => setSelected(null)} />
          ) : (
            <div className="rounded-lg border border-dashed border-border bg-bg p-8 text-center text-text-secondary">
              Pilih laporan untuk melihat detail dan menandainya.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function AnomalyRow({ a }: { a: Anomaly }) {
  const resolve = useResolveAnomaly()
  const toast = useToast()
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {ANOMALY_LABEL[a.type]} · {roomText(a.room)}
        </p>
        <p className="text-xs text-text-secondary">
          {a.reservation.user.name} · {a.reservation.code} · {formatWib(a.reservation.startsAt)}
        </p>
        {a.detail && <p className="text-xs text-text-secondary">{a.detail}</p>}
      </div>
      {a.resolvedAt ? (
        <Pill tone="success" icon={<CircleCheck aria-hidden className="size-3.5" />}>
          Selesai
        </Pill>
      ) : (
        <Button
          variant="secondary"
          className="h-9 px-3 text-sm"
          loading={resolve.isPending}
          onClick={() =>
            resolve.mutate(a.id, {
              onSuccess: () => toast.success('Anomali ditandai selesai.'),
              onError: (e) => toast.error(toApiError(e).message),
            })
          }
        >
          <span className="sr-only">{`${ANOMALY_LABEL[a.type]} ${roomText(a.room)}: `}</span>
          Tandai selesai
        </Button>
      )}
    </li>
  )
}

function AnomaliesTab() {
  const [status, setStatus] = useState<'open' | 'resolved'>('open')
  const [page, setPage] = useState(1)
  const list = useAnomalies(status, page, true)
  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Select
          label="Status anomali"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as 'open' | 'resolved')
            setPage(1)
          }}
        >
          <option value="open">Belum ditangani</option>
          <option value="resolved">Selesai</option>
        </Select>
      </div>
      {list.isError && !list.data ? (
        <div className="space-y-3">
          <Alert>{toApiError(list.error).message}</Alert>
          <Button variant="secondary" onClick={() => list.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : (
        <ul aria-label="Daftar anomali" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-bg">
          {list.isPending ? (
            <li className="p-4">
              <Skeleton className="h-10 w-full" />
            </li>
          ) : list.data.data.length === 0 ? (
            <li className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <ShieldAlert aria-hidden className="size-10 text-text-muted" />
              <p className="font-heading text-lg font-bold">{status === 'open' ? 'Tidak ada anomali terbuka' : 'Belum ada anomali selesai'}</p>
            </li>
          ) : (
            list.data.data.map((a) => <AnomalyRow key={a.id} a={a} />)
          )}
        </ul>
      )}
      {list.data && list.data.meta.total > 0 && (
        <Pagination page={list.data.meta.page} totalPages={list.data.meta.totalPages} total={list.data.meta.total} noun="anomali" onPage={setPage} />
      )}
    </div>
  )
}

type Tab = 'pending' | 'history' | 'anomalies'

/** P008 Moderasi Laporan (FR-A02) + antrean anomali check-in (FR-X02). */
export function ModerationPage() {
  const [tab, setTab] = useState<Tab>('pending')
  // Hitungan tab dari respons moderasi (counts berlaku untuk semua filter).
  const counts = useModeration({ tab: 'pending', category: '', status: '', q: '', page: 1 }).data?.counts
  return (
    <div className="space-y-4">
      <p className="text-text-secondary">Tinjau laporan ketidaksesuaian dari mahasiswa dan antrean anomali penggunaan.</p>
      <Tabs
        label="Moderasi"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'pending', label: 'Crowdsourcing', count: counts?.pending },
          { value: 'history', label: 'Riwayat' },
          { value: 'anomalies', label: 'Anomali', count: counts?.openAnomalies },
        ]}
      />
      {tab === 'anomalies' ? <AnomaliesTab /> : <ReportsTab key={tab} tab={tab} />}
    </div>
  )
}
