import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Skeleton } from './controls'

/** Warna seri grafik: brand merah Telkom + netral (bukan warna status, agar tidak dikira Terisi). */
export const CHART = { brand: '#B6252A', grid: '#E2E8F0', axis: '#475569' } as const

export function StatCard({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-bg p-4">
      <div className="flex items-center justify-between gap-2 text-sm text-text-secondary">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-1 font-heading text-2xl font-bold">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-text-secondary">{hint}</div>}
    </div>
  )
}

export function StatGrid({ loading, children, count = 4 }: { loading?: boolean; children: ReactNode; count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy={loading}>
      {loading ? Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-24 w-full" />) : children}
    </div>
  )
}

interface ChartFrameProps {
  title: string
  loading?: boolean
  empty?: boolean
  emptyText?: string
  children: ReactNode
  /** Alternatif aksesibel: tabel data (disembunyikan secara visual, tetap terbaca pembaca layar). */
  table?: { columns: string[]; rows: (string | number)[][] }
  className?: string
}

/** Bingkai grafik Figma (ChartFrame): judul, grafik, dan tabel data sebagai alternatif aksesibel. */
export function ChartFrame({ title, loading, empty, emptyText = 'Tidak ada data pada periode ini.', children, table, className }: ChartFrameProps) {
  return (
    <figure className={cn('rounded-lg border border-border bg-bg p-4', className)} aria-label={title}>
      <figcaption className="mb-3 font-heading text-base font-bold">{title}</figcaption>
      {loading ? (
        <Skeleton className="h-60 w-full" />
      ) : empty ? (
        <p className="grid h-60 place-items-center text-sm text-text-secondary">{emptyText}</p>
      ) : (
        <>
          <div className="h-60 w-full" aria-hidden>
            {children}
          </div>
          {table && (
            <table className="sr-only">
              <caption>{title}</caption>
              <thead>
                <tr>
                  {table.columns.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={j}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </figure>
  )
}
