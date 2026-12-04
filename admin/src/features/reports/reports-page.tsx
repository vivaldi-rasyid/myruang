import { ChevronDown, Download } from 'lucide-react'
import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ChartFrame, StatCard, StatGrid } from '@/components/ui/chart-frame'
import { HBar, shortDate, TrendLine } from '@/components/ui/charts'
import { Pagination, Select, Skeleton, Tabs } from '@/components/ui/controls'
import { useToast } from '@/components/ui/toast'
import { CATEGORY_LABEL } from '@/features/moderation/moderation-page'
import { useBuildings } from '@/features/rooms/rooms-api'
import { toApiError } from '@/lib/api-error'
import { formatWib } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useCrowdsourcing, useExport, useUtilization, wibDate, type Range, type Utilization } from './reports-api'

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
const pct = (x: number) => `${Math.round(x * 100)}%`
const num = (x: number) => x.toLocaleString('id-ID', { maximumFractionDigits: 1 })

/** Heatmap jam × hari (WIB). Setiap sel memuat angka (tidak hanya warna) + label aksesibel. */
export function Heatmap({ cells }: { cells: Utilization['heatmap'] }) {
  const hours = (() => {
    const hs = cells.filter((c) => c.sessions > 0).map((c) => c.hour)
    const lo = Math.min(7, ...hs)
    const hi = Math.max(20, ...hs)
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  })()
  const at = new Map(cells.map((c) => [`${c.dow}-${c.hour}`, c.sessions]))
  const max = Math.max(1, ...cells.map((c) => c.sessions))
  return (
    <div className="overflow-x-auto" role="group" aria-label="Heatmap sesi per jam dan hari (WIB)">
      <table className="w-full min-w-[560px] border-separate border-spacing-1 text-center text-xs">
        <caption className="sr-only">Jumlah sesi per hari dan jam (WIB)</caption>
        <thead>
          <tr>
            <th scope="col" className="w-20">
              <span className="sr-only">Hari</span>
            </th>
            {hours.map((h) => (
              <th key={h} scope="col" className="font-medium text-text-secondary">
                {String(h).padStart(2, '0')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DAYS.map((d, dow) => (
            <tr key={d}>
              <th scope="row" className="pr-2 text-right font-medium text-text-secondary">
                {d}
              </th>
              {hours.map((h) => {
                const v = at.get(`${dow}-${h}`) ?? 0
                return (
                  <td
                    key={h}
                    title={`${d} ${String(h).padStart(2, '0')}:00 — ${v} sesi`}
                    aria-label={`${d} ${String(h).padStart(2, '0')}:00, ${v} sesi`}
                    className={cn('h-8 rounded-sm tabular-nums', v === 0 ? 'bg-bg-subtle text-text-muted' : 'text-text')}
                    style={v > 0 ? { backgroundColor: `rgb(182 37 42 / ${0.12 + 0.6 * (v / max)})`, color: v / max > 0.6 ? '#fff' : undefined } : undefined}
                  >
                    {v}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ExportMenu({ range }: { range: Range }) {
  const [open, setOpen] = useState(false)
  const exp = useExport()
  const toast = useToast()
  const run = (format: 'xlsx' | 'csv') => {
    setOpen(false)
    exp.mutate(
      { range, format },
      {
        onSuccess: () => toast.success(`Laporan diekspor (${format === 'xlsx' ? 'Excel' : 'CSV'}).`),
        onError: (e) => toast.error(toApiError(e).message),
      },
    )
  }
  return (
    <div className="relative">
      <Button variant="secondary" aria-haspopup="menu" aria-expanded={open} loading={exp.isPending} onClick={() => setOpen((o) => !o)}>
        <Download aria-hidden className="size-4" />
        Ekspor
        <ChevronDown aria-hidden className="size-4" />
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-56 rounded-md border border-border bg-bg p-1 shadow-md" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          <button role="menuitem" type="button" className="block h-10 w-full rounded-sm px-3 text-left text-sm hover:bg-bg-subtle" onClick={() => run('xlsx')}>
            Excel (.xlsx)
          </button>
          <button role="menuitem" type="button" className="block h-10 w-full rounded-sm px-3 text-left text-sm hover:bg-bg-subtle" onClick={() => run('csv')}>
            CSV (.csv)
          </button>
          <p className="px-3 py-2 text-xs text-text-secondary">PDF belum tersedia.</p>
        </div>
      )}
    </div>
  )
}

function ErrorBox({ title, error, retry }: { title: string; error: unknown; retry: () => void }) {
  return (
    <div className="space-y-3 rounded-lg border border-border bg-bg p-6">
      <Alert>
        <strong className="block">{title}</strong>
        {toApiError(error).message}
      </Alert>
      <Button variant="secondary" onClick={retry}>
        Coba lagi
      </Button>
    </div>
  )
}

function UtilizationTab({ range }: { range: Range }) {
  const [page, setPage] = useState(1)
  const q = useUtilization(range, page)
  const d = q.data
  if (q.isError && !d) return <ErrorBox title="Laporan gagal dimuat" error={q.error} retry={() => q.refetch()} />
  const empty = d !== undefined && d.kpi.sessions === 0
  return (
    <div className="space-y-4" aria-busy={q.isFetching}>
      <StatGrid loading={q.isPending}>
        <StatCard label="Total sesi" value={d?.kpi.sessions ?? 0} hint={`${d?.kpi.uniqueUsers ?? 0} pengguna unik`} />
        <StatCard label="Jam terpakai" value={num(d?.kpi.hoursUsed ?? 0)} hint={`${d?.kpi.rooms ?? 0} ruangan aktif`} />
        <StatCard label="Rata-rata durasi" value={`${num(d?.kpi.avgDurationMin ?? 0)} mnt`} />
        <StatCard label="Tingkat pemanfaatan" value={pct(d?.kpi.utilizationRate ?? 0)} hint="Dari jam operasional 07:00–21:00" />
      </StatGrid>
      {empty ? (
        <div className="rounded-lg border border-border bg-bg p-10 text-center">
          <p className="font-heading text-lg font-bold">Tidak ada data pada periode ini</p>
          <p className="text-text-secondary">Ubah rentang tanggal atau gedung.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartFrame
              title="Jam terpakai per ruangan (10 teratas)"
              loading={q.isPending}
              empty={!d?.byRoom.length}
              table={{ columns: ['Ruangan', 'Jam terpakai', 'Sesi'], rows: (d?.byRoom ?? []).slice(0, 10).map((r) => [r.label, r.hoursUsed, r.sessions]) }}
            >
              <HBar name="Jam terpakai" data={(d?.byRoom ?? []).slice(0, 10).map((r) => ({ label: r.label, value: r.hoursUsed }))} />
            </ChartFrame>
            <ChartFrame
              title="Sesi per hari"
              loading={q.isPending}
              empty={!d?.byDay.length}
              table={{ columns: ['Tanggal', 'Sesi', 'Jam terpakai'], rows: (d?.byDay ?? []).map((r) => [r.date, r.sessions, r.hoursUsed]) }}
            >
              <TrendLine name="Sesi" data={(d?.byDay ?? []).map((r) => ({ label: shortDate(r.date), value: r.sessions }))} />
            </ChartFrame>
          </div>
          <section className="rounded-lg border border-border bg-bg p-4">
            <h2 className="mb-3 font-heading text-base font-bold">Heatmap penggunaan (jam × hari)</h2>
            {q.isPending ? <Skeleton className="h-52 w-full" /> : <Heatmap cells={d?.heatmap ?? []} />}
          </section>
          <section className="space-y-3">
            <div className="overflow-x-auto rounded-lg border border-border bg-bg">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Tabel penggunaan ruangan</caption>
                <thead className="bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-text-secondary">
                  <tr>
                    <th scope="col" className="px-4 py-3">Tanggal</th>
                    <th scope="col" className="px-4 py-3">Ruangan</th>
                    <th scope="col" className="px-4 py-3">Digunakan untuk</th>
                    <th scope="col" className="px-4 py-3">Pengguna</th>
                    <th scope="col" className="px-4 py-3 text-right">Durasi</th>
                  </tr>
                </thead>
                <tbody>
                  {q.isPending ? (
                    <tr>
                      <td colSpan={5} className="p-4">
                        <Skeleton className="h-6 w-full" />
                      </td>
                    </tr>
                  ) : (
                    d?.table.data.map((r, i) => (
                      <tr key={i} className="border-t border-border">
                        <td className="px-4 py-3">{formatWib(r.checkedInAt)}</td>
                        <td className="px-4 py-3">{r.room}</td>
                        <td className="px-4 py-3">{r.purpose ?? '—'}</td>
                        <td className="px-4 py-3">{r.user}</td>
                        <td className="px-4 py-3 text-right">{num(r.durationMin)} mnt</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {d && d.table.meta.total > 0 && <Pagination page={d.table.meta.page} totalPages={d.table.meta.totalPages} total={d.table.meta.total} noun="sesi" onPage={setPage} />}
          </section>
        </>
      )}
    </div>
  )
}

function CrowdsourcingTab({ range }: { range: Range }) {
  const q = useCrowdsourcing(range)
  const d = q.data
  if (q.isError && !d) return <ErrorBox title="Laporan gagal dimuat" error={q.error} retry={() => q.refetch()} />
  const empty = d !== undefined && d.kpi.total === 0
  return (
    <div className="space-y-4" aria-busy={q.isFetching}>
      <StatGrid loading={q.isPending}>
        <StatCard label="Total laporan" value={d?.kpi.total ?? 0} hint={`${d?.kpi.pending ?? 0} menunggu`} />
        <StatCard label="Valid" value={d?.kpi.valid ?? 0} />
        <StatCard label="Tidak valid" value={d?.kpi.invalid ?? 0} />
        <StatCard label="Tingkat valid" value={pct(d?.kpi.validRate ?? 0)} hint="Valid ÷ (valid + tidak valid)" />
      </StatGrid>
      {empty ? (
        <div className="rounded-lg border border-border bg-bg p-10 text-center">
          <p className="font-heading text-lg font-bold">Tidak ada data pada periode ini</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartFrame
              title="Laporan per kategori"
              loading={q.isPending}
              empty={!d?.byCategory.length}
              table={{ columns: ['Kategori', 'Jumlah'], rows: (d?.byCategory ?? []).map((c) => [CATEGORY_LABEL[c.category as keyof typeof CATEGORY_LABEL] ?? c.category, c.count]) }}
            >
              <HBar name="Laporan" data={(d?.byCategory ?? []).map((c) => ({ label: CATEGORY_LABEL[c.category as keyof typeof CATEGORY_LABEL] ?? c.category, value: c.count }))} />
            </ChartFrame>
            <ChartFrame
              title="Laporan per hari"
              loading={q.isPending}
              empty={!d?.byDay.length}
              table={{ columns: ['Tanggal', 'Laporan'], rows: (d?.byDay ?? []).map((r) => [r.date, r.count]) }}
            >
              <TrendLine name="Laporan" data={(d?.byDay ?? []).map((r) => ({ label: shortDate(r.date), value: r.count }))} />
            </ChartFrame>
          </div>
          <section className="overflow-x-auto rounded-lg border border-border bg-bg">
            <table className="w-full text-left text-sm">
              <caption className="px-4 py-3 text-left font-heading text-base font-bold">Ruangan dengan laporan terbanyak</caption>
              <thead className="bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-3">Ruangan</th>
                  <th scope="col" className="px-4 py-3 text-right">Laporan</th>
                </tr>
              </thead>
              <tbody>
                {(d?.topRooms ?? []).map((r) => (
                  <tr key={r.roomId} className="border-t border-border">
                    <td className="px-4 py-3">{r.label}</td>
                    <td className="px-4 py-3 text-right">{r.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}

/** P010 Laporan Pemanfaatan (FR-A04) + crowdsourcing; ekspor Excel/CSV. */
export function ReportsPage() {
  const [tab, setTab] = useState<'utilization' | 'crowdsourcing'>('utilization')
  const [from, setFrom] = useState(() => wibDate(-29))
  const [to, setTo] = useState(() => wibDate(0))
  const [buildingId, setBuildingId] = useState('')
  const buildings = useBuildings()
  const range: Range = { from, to, buildingId }
  const invalid = from > to

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary">Pemanfaatan ruangan berdasarkan check-in, serta laporan crowdsourcing mahasiswa.</p>
        <ExportMenu range={range} />
      </div>
      <Tabs label="Jenis laporan" value={tab} onChange={setTab} items={[{ value: 'utilization', label: 'Pemanfaatan' }, { value: 'crowdsourcing', label: 'Crowdsourcing' }]} />
      <div role="group" aria-label="Filter laporan" className="grid gap-3 rounded-lg border border-border bg-bg p-4 md:grid-cols-3">
        <label className="space-y-1.5 text-sm font-medium">
          Dari tanggal
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="mt-1.5 block h-11 w-full rounded-md border border-border bg-bg px-3.5 text-base" />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          Sampai tanggal
          <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="mt-1.5 block h-11 w-full rounded-md border border-border bg-bg px-3.5 text-base" />
        </label>
        <Select label="Gedung" value={buildingId} onChange={(e) => setBuildingId(e.target.value)}>
          <option value="">Semua gedung</option>
          {buildings.data?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </Select>
      </div>
      {invalid ? <Alert>Tanggal awal harus sebelum atau sama dengan tanggal akhir.</Alert> : tab === 'utilization' ? <UtilizationTab key={`${from}${to}${buildingId}`} range={range} /> : <CrowdsourcingTab range={range} />}
    </div>
  )
}
