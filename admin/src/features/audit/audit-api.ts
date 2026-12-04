import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { Paginated } from '@/features/rooms/rooms-api'
import { request } from '@/lib/http'

export interface AuditLog {
  id: string
  createdAt: string
  actor: { id: string; name: string; email: string } | null
  action: string
  entityType: string
  entityId: string | null
  before: unknown
  after: unknown
  ip: string | null
}

export interface AuditParams {
  page: number
  action?: string
  from?: string
  to?: string
}

export const useAuditLogs = (p: AuditParams) =>
  useQuery({
    queryKey: ['admin', 'audit', p],
    queryFn: ({ signal }) =>
      request<Paginated<AuditLog>>('/admin/audit-logs', {
        query: { page: p.page, pageSize: 20, action: p.action || undefined, from: p.from || undefined, to: p.to || undefined },
        signal,
      }),
    placeholderData: keepPreviousData,
  })
