import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/lib/http'
import type { Paginated } from '@/features/rooms/rooms-api'

export type ReportCategory = 'STATUS_MISMATCH' | 'FACILITY_DAMAGE' | 'CLEANLINESS' | 'OTHER'
export type ReportStatus = 'PENDING' | 'VALID' | 'INVALID'
export type RoomStatusName = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED'

export interface Report {
  id: string
  code: string
  category: ReportCategory
  description: string | null
  photoUrl: string | null
  claimedStatus: RoomStatusName
  status: ReportStatus
  adminNote: string | null
  room: { id: string; number: string; name: string | null; floor: number; building: { id: string; name: string; code: string } }
  createdAt: string
  reviewedAt: string | null
  author: { id: string; name: string; nimNip: string | null }
  reviewedBy: { id: string; name: string } | null
}

export interface ModerationCounts {
  pending: number
  valid: number
  invalid: number
  openAnomalies: number
}

export type AnomalyType = 'LONG_DURATION' | 'SHORT_DURATION' | 'OVER_LIMIT' | 'STATUS_FLAPPING'
export interface Anomaly {
  id: string
  type: AnomalyType
  detail: string | null
  room: Report['room']
  reservation: { id: string; code: string; startsAt: string; endsAt: string; user: { id: string; name: string } }
  createdAt: string
  resolvedAt: string | null
}

export interface ModerationParams {
  tab: 'pending' | 'history'
  category?: ReportCategory | ''
  status?: 'VALID' | 'INVALID' | ''
  q?: string
  page: number
}

export const modKeys = { all: ['admin', 'moderation'] as const }

export const moderationApi = {
  list: (p: ModerationParams, signal?: AbortSignal) =>
    request<Paginated<Report> & { counts: ModerationCounts }>('/admin/moderation', {
      query: { tab: p.tab, category: p.category || undefined, status: p.tab === 'history' ? p.status || undefined : undefined, q: p.q?.trim() || undefined, page: p.page, pageSize: 10 },
      signal,
    }),
  valid: (id: string, note: string) =>
    request<{ report: Report; statusApplied: boolean }>(`/admin/reports/${id}/valid`, { method: 'POST', body: note.trim() ? { note: note.trim() } : {} }),
  invalid: (id: string, reason: string) =>
    request<{ report: Report; statusApplied: boolean }>(`/admin/reports/${id}/invalid`, { method: 'POST', body: { reason: reason.trim() } }),
  anomalies: (status: 'open' | 'resolved', page: number, signal?: AbortSignal) =>
    request<Paginated<Anomaly>>('/admin/anomalies', { query: { status, page, pageSize: 10 }, signal }),
  resolveAnomaly: (id: string) => request<{ success: true }>(`/admin/anomalies/${id}/resolve`, { method: 'POST' }),
}

export const useModeration = (p: ModerationParams) =>
  useQuery({ queryKey: [...modKeys.all, 'list', p], queryFn: ({ signal }) => moderationApi.list(p, signal), placeholderData: keepPreviousData })

export const useAnomalies = (status: 'open' | 'resolved', page: number, enabled: boolean) =>
  useQuery({ queryKey: [...modKeys.all, 'anomalies', status, page], queryFn: ({ signal }) => moderationApi.anomalies(status, page, signal), placeholderData: keepPreviousData, enabled })

export function useReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; kind: 'valid' | 'invalid'; text: string }) =>
      v.kind === 'valid' ? moderationApi.valid(v.id, v.text) : moderationApi.invalid(v.id, v.text),
    // Juga saat gagal (mis. ALREADY_REVIEWED oleh admin lain) → muat ulang antrean.
    onSettled: () => qc.invalidateQueries({ queryKey: modKeys.all }),
  })
}

export function useResolveAnomaly() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: moderationApi.resolveAnomaly, onSettled: () => qc.invalidateQueries({ queryKey: modKeys.all }) })
}
