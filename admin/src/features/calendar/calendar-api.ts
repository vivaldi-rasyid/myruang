import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/lib/http'

export type SyncStatus = 'OK' | 'SYNCING' | 'FAILED' | 'DISABLED'

export interface CalendarSource {
  id: string
  provider: 'GOOGLE' | 'MOCK'
  externalId: string
  name: string
  accountEmail: string | null
  syncEnabled: boolean
  syncIntervalMin: number
  syncStatus: SyncStatus
  lastSyncAt: string | null
  lastError: string | null
  hasCredentials: boolean
  rooms: { id: string; number: string; buildingCode: string }[]
  eventCount: number
}

export interface CreateCalendarInput {
  provider: 'GOOGLE' | 'MOCK'
  externalId: string
  name: string
  accountEmail?: string
  refreshToken?: string
  syncIntervalMin: number
  roomIds: string[]
}

export interface SyncResult {
  ok: boolean
  events: number
  error?: string
  skipped?: 'BUSY' | 'DISABLED' | 'NOT_FOUND'
  calendar: CalendarSource
}

const KEY = ['admin', 'calendars'] as const

export const calendarApi = {
  list: () => request<{ data: CalendarSource[] }>('/admin/calendars'),
  create: (b: CreateCalendarInput) => request<CalendarSource>('/admin/calendars', { method: 'POST', body: b }),
  update: (id: string, b: { name?: string; syncEnabled?: boolean; syncIntervalMin?: number; refreshToken?: string }) =>
    request<CalendarSource>(`/admin/calendars/${id}`, { method: 'PUT', body: b }),
  remove: (id: string) => request<{ success: true }>(`/admin/calendars/${id}`, { method: 'DELETE' }),
  mappings: (id: string, roomIds: string[]) => request<CalendarSource>(`/admin/calendars/${id}/mappings`, { method: 'PUT', body: { roomIds } }),
  sync: (id: string) => request<SyncResult>(`/admin/calendars/${id}/sync`, { method: 'POST' }),
}

export const useCalendars = () => useQuery({ queryKey: KEY, queryFn: calendarApi.list, select: (r) => r.data })

function useCal<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSettled: () => qc.invalidateQueries({ queryKey: KEY }) })
}
export const useCreateCalendar = () => useCal(calendarApi.create)
export const useUpdateCalendar = () => useCal(({ id, ...b }: { id: string; name?: string; syncEnabled?: boolean; syncIntervalMin?: number; refreshToken?: string }) => calendarApi.update(id, b))
export const useDeleteCalendar = () => useCal(calendarApi.remove)
export const useSetMappings = () => useCal((v: { id: string; roomIds: string[] }) => calendarApi.mappings(v.id, v.roomIds))
export const useSyncCalendar = () => useCal(calendarApi.sync)
