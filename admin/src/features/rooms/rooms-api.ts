import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/lib/http'

export type RoomStatus = 'AVAILABLE' | 'RESERVED' | 'OCCUPIED'

export interface BuildingRef {
  id: string
  name: string
  code: string
}

export interface RoomFacility {
  id: string
  name: string
  icon: string | null
  quantity: number
}

export interface AdminRoom {
  id: string
  number: string
  name: string | null
  floor: number
  capacity: number
  building: BuildingRef
  facilities: RoomFacility[]
  thumbnail: string | null
  status: { status: RoomStatus; source: string | null; since: string | null; until: string | null }
  isActive: boolean
  qrCode: string
}

export interface RoomImage {
  id: string
  url: string
  sortOrder: number
}

export interface AdminRoomDetail extends Omit<AdminRoom, 'thumbnail'> {
  description: string | null
  images: RoomImage[]
  createdAt: string
  updatedAt: string
}

export interface Paginated<T> {
  data: T[]
  meta: { page: number; pageSize: number; total: number; totalPages: number }
}

export type RoomSort = 'building' | 'capacity' | 'floor' | 'createdAt'

export interface RoomListParams {
  page: number
  pageSize?: number
  q?: string
  /** Kode gedung atau uuid. */
  building?: string
  status?: 'active' | 'inactive' | ''
  sort: RoomSort
  order: 'asc' | 'desc'
}

export interface RoomInput {
  buildingId: string
  number: string
  name: string | null
  floor: number
  capacity: number
  description: string | null
  isActive: boolean
  facilities: { facilityId: string; quantity: number }[]
}

export interface Building {
  id: string
  name: string
  code: string
  address: string | null
  roomCount: number
}
export interface Facility {
  id: string
  name: string
  icon: string | null
}

export const roomKeys = {
  all: ['admin', 'rooms'] as const,
  list: (p: RoomListParams) => ['admin', 'rooms', 'list', p] as const,
  detail: (id: string) => ['admin', 'rooms', 'detail', id] as const,
}

export const roomsApi = {
  list: (p: RoomListParams, signal?: AbortSignal) =>
    request<Paginated<AdminRoom>>('/admin/rooms', {
      query: { ...p, pageSize: p.pageSize ?? 10, q: p.q?.trim() || undefined, status: p.status || undefined },
      signal,
    }),
  get: (id: string) => request<AdminRoomDetail>(`/admin/rooms/${id}`),
  create: (b: RoomInput) => request<AdminRoomDetail>('/admin/rooms', { method: 'POST', body: b }),
  update: (id: string, b: Partial<RoomInput>) => request<AdminRoomDetail>(`/admin/rooms/${id}`, { method: 'PUT', body: b }),
  remove: (id: string) =>
    request<{ success: true; cancelledReservations: number }>(`/admin/rooms/${id}`, { method: 'DELETE' }),
  uploadImage: (id: string, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<RoomImage>(`/admin/rooms/${id}/images`, { method: 'POST', body: fd })
  },
  removeImage: (id: string, imageId: string) =>
    request<{ success: true }>(`/admin/rooms/${id}/images/${imageId}`, { method: 'DELETE' }),
  buildings: () => request<{ data: Building[] }>('/buildings'),
  facilities: () => request<{ data: Facility[] }>('/facilities'),
}

export const useRooms = (p: RoomListParams) =>
  useQuery({
    queryKey: roomKeys.list(p),
    queryFn: ({ signal }) => roomsApi.list(p, signal),
    placeholderData: keepPreviousData,
  })

export const useRoomDetail = (id: string | null) =>
  useQuery({ queryKey: roomKeys.detail(id ?? ''), queryFn: () => roomsApi.get(id as string), enabled: !!id })

export const useBuildings = () =>
  useQuery({ queryKey: ['buildings'], queryFn: roomsApi.buildings, staleTime: 5 * 60_000, select: (r) => r.data })

export const useFacilities = () =>
  useQuery({ queryKey: ['facilities'], queryFn: roomsApi.facilities, staleTime: 5 * 60_000, select: (r) => r.data })

function useInvalidateRooms() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: roomKeys.all })
}

export function useSaveRoom() {
  const inv = useInvalidateRooms()
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: RoomInput }) =>
      id ? roomsApi.update(id, input) : roomsApi.create(input),
    onSuccess: inv,
  })
}

export function useDeleteRoom() {
  const inv = useInvalidateRooms()
  return useMutation({ mutationFn: roomsApi.remove, onSuccess: inv })
}

export function useUploadImage(roomId: string) {
  const inv = useInvalidateRooms()
  return useMutation({ mutationFn: (file: File) => roomsApi.uploadImage(roomId, file), onSuccess: inv })
}

export function useRemoveImage(roomId: string) {
  const inv = useInvalidateRooms()
  return useMutation({ mutationFn: (imageId: string) => roomsApi.removeImage(roomId, imageId), onSuccess: inv })
}
