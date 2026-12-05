import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import type { Paginated } from '@/features/rooms/rooms-api'
import { request, type DownloadedFile } from '@/lib/http'
import { appNowMs } from '@/lib/app-clock'

export interface Range {
  from: string
  to: string
  buildingId?: string
}

export interface Utilization {
  range: { from: string; to: string; days: number }
  kpi: { sessions: number; hoursUsed: number; avgDurationMin: number; uniqueUsers: number; rooms: number; utilizationRate: number }
  byRoom: { roomId: string; label: string; sessions: number; hoursUsed: number }[]
  byDay: { date: string; sessions: number; hoursUsed: number }[]
  heatmap: { dow: number; hour: number; sessions: number }[]
  table: Paginated<{ date: string; checkedInAt: string; room: string; purpose: string | null; user: string; durationMin: number }>
}

export interface Crowdsourcing {
  range: { from: string; to: string; days: number }
  kpi: { total: number; pending: number; valid: number; invalid: number; validRate: number }
  byCategory: { category: string; count: number }[]
  byDay: { date: string; count: number }[]
  topRooms: { roomId: string; label: string; count: number }[]
}

export interface Dashboard {
  rooms: { total: number; available: number; occupied: number; reserved: number }
  sessionsToday: number
  activeSessions: number
  pendingReports: number
  openAnomalies: number
  last7Days: { date: string; sessions: number; hoursUsed: number }[]
  recentReports: { id: string; code: string; category: string; status: string; room: string; createdAt: string }[]
}

const q = (r: Range) => ({ from: r.from, to: r.to, buildingId: r.buildingId || undefined })

export const reportsApi = {
  utilization: (r: Range, page: number, signal?: AbortSignal) =>
    request<Utilization>('/admin/reports/utilization', { query: { ...q(r), page, pageSize: 10 }, signal }),
  crowdsourcing: (r: Range, signal?: AbortSignal) => request<Crowdsourcing>('/admin/reports/crowdsourcing', { query: q(r), signal }),
  dashboard: (signal?: AbortSignal) => request<Dashboard>('/admin/dashboard', { signal }),
  export: (r: Range, format: 'xlsx' | 'csv') =>
    request<DownloadedFile>('/admin/reports/utilization/export', { query: { ...q(r), format }, responseType: 'file' }),
}

export const useUtilization = (r: Range, page: number, enabled = true) =>
  useQuery({ queryKey: ['admin', 'reports', 'utilization', r, page], queryFn: ({ signal }) => reportsApi.utilization(r, page, signal), placeholderData: keepPreviousData, enabled })

export const useCrowdsourcing = (r: Range, enabled = true) =>
  useQuery({ queryKey: ['admin', 'reports', 'crowdsourcing', r], queryFn: ({ signal }) => reportsApi.crowdsourcing(r, signal), placeholderData: keepPreviousData, enabled })

export const useDashboard = () =>
  useQuery({ queryKey: ['admin', 'dashboard'], queryFn: ({ signal }) => reportsApi.dashboard(signal), staleTime: 15_000 })

/** Unduh berkas hasil API lewat tautan sementara. */
export function saveFile(f: DownloadedFile, fallbackName: string) {
  const url = URL.createObjectURL(f.blob)
  const a = document.createElement('a')
  a.href = url
  a.download = f.filename ?? fallbackName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const useExport = () =>
  useMutation({
    mutationFn: ({ range, format }: { range: Range; format: 'xlsx' | 'csv' }) => reportsApi.export(range, format),
    onSuccess: (f, v) => saveFile(f, `pemanfaatan-ruangan_${v.range.from}_${v.range.to}.${v.format}`),
  })

/** Tanggal WIB (YYYY-MM-DD) `offsetDays` dari hari ini. */
export function wibDate(offsetDays = 0, now = appNowMs()) {
  return new Date(now + 7 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10)
}
