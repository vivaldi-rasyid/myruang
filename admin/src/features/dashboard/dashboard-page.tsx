import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ChartFrame, StatCard, StatGrid } from '@/components/ui/chart-frame'
import { shortDate, TrendLine } from '@/components/ui/charts'
import { Skeleton } from '@/components/ui/controls'
import { CATEGORY_LABEL } from '@/features/moderation/moderation-page'
import { useAuth } from '@/features/auth/auth-context'
import { useDashboard } from '@/features/reports/reports-api'
import { toApiError } from '@/lib/api-error'
import { formatWib } from '@/lib/format'

/** Dashboard: status ruangan sekarang, sesi, antrean, tren 7 hari, laporan terbaru. */
export function DashboardPage() {
  const { user } = useAuth()
  const q = useDashboard()
  const d = q.data

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-2xl font-bold">Selamat datang, {user?.name}</h2>
        <p className="text-text-secondary">Ringkasan pemanfaatan ruangan hari ini.</p>
      </div>

      {q.isError && !d ? (
        <div className="space-y-3 rounded-lg border border-border bg-bg p-6">
          <Alert>
            <strong className="block">Dashboard gagal dimuat</strong>
            {toApiError(q.error).message}
          </Alert>
          <Button variant="secondary" onClick={() => q.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : (
        <>
          <StatGrid loading={q.isPending}>
            <StatCard label="Ruangan tersedia" value={`${d?.rooms.available ?? 0} / ${d?.rooms.total ?? 0}`} hint={`${d?.rooms.reserved ?? 0} dipesan · ${d?.rooms.occupied ?? 0} terisi`} />
            <StatCard label="Sesi hari ini" value={d?.sessionsToday ?? 0} hint={`${d?.activeSessions ?? 0} sedang berlangsung`} />
            <StatCard label="Laporan menunggu" value={d?.pendingReports ?? 0} hint="Perlu ditinjau" />
            <StatCard label="Anomali terbuka" value={d?.openAnomalies ?? 0} hint="Belum ditangani" />
          </StatGrid>

          {d && d.rooms.total === 0 ? (
            <div className="rounded-lg border border-border bg-bg p-10 text-center">
              <p className="font-heading text-lg font-bold">Belum ada ruangan</p>
              <p className="mb-3 text-text-secondary">Tambahkan ruangan atau hubungkan kalender untuk mulai.</p>
              <div className="flex justify-center gap-3">
                <Link to="/rooms" className="font-semibold text-brand hover:underline">Kelola ruangan</Link>
                <Link to="/calendar" className="font-semibold text-brand hover:underline">Kalender</Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              <ChartFrame
                title="Sesi 7 hari terakhir"
                loading={q.isPending}
                empty={!d?.last7Days.some((x) => x.sessions > 0)}
                table={{ columns: ['Tanggal', 'Sesi', 'Jam terpakai'], rows: (d?.last7Days ?? []).map((r) => [r.date, r.sessions, r.hoursUsed]) }}
              >
                <TrendLine name="Sesi" data={(d?.last7Days ?? []).map((r) => ({ label: shortDate(r.date), value: r.sessions }))} />
              </ChartFrame>
              <section className="rounded-lg border border-border bg-bg">
                <div className="flex items-center justify-between px-4 py-3">
                  <h3 className="font-heading text-base font-bold">Laporan terbaru</h3>
                  <Link to="/moderation" className="text-sm font-semibold text-brand hover:underline">
                    Lihat semua
                  </Link>
                </div>
                {q.isPending ? (
                  <div className="p-4">
                    <Skeleton className="h-24 w-full" />
                  </div>
                ) : d && d.recentReports.length === 0 ? (
                  <p className="px-4 pb-6 text-sm text-text-secondary">Belum ada laporan.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {d?.recentReports.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {r.code} · {r.room}
                          </span>
                          <span className="block truncate text-xs text-text-secondary">
                            {CATEGORY_LABEL[r.category as keyof typeof CATEGORY_LABEL] ?? r.category} · {formatWib(r.createdAt)}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-text-secondary">{r.status === 'PENDING' ? 'Menunggu' : r.status === 'VALID' ? 'Valid' : 'Tidak valid'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  )
}
