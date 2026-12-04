import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Paginated } from '@/features/rooms/rooms-api'
import type { Role } from '@/features/auth/auth-api'
import { request } from '@/lib/http'

export interface AdminUser {
  id: string
  name: string
  email: string
  nimNip: string | null
  role: Role
  isActive: boolean
  mustChangePassword: boolean
  lastLoginAt: string | null
  createdAt: string
}

export interface UserListParams {
  page: number
  q?: string
  role?: Role | ''
  status?: 'active' | 'inactive' | ''
}

export interface CreateUserInput {
  name: string
  email: string
  nimNip?: string
  role: Role
  password?: string
}

export const userKeys = { all: ['admin', 'users'] as const }

export const usersApi = {
  list: (p: UserListParams, signal?: AbortSignal) =>
    request<Paginated<AdminUser>>('/admin/users', {
      query: { page: p.page, pageSize: 10, q: p.q?.trim() || undefined, role: p.role || undefined, status: p.status || undefined, sort: 'name', order: 'asc' },
      signal,
    }),
  create: (b: CreateUserInput) => request<{ user: AdminUser; temporaryPassword?: string }>('/admin/users', { method: 'POST', body: b }),
  update: (id: string, b: { name: string; nimNip: string | null; role: Role }) => request<AdminUser>(`/admin/users/${id}`, { method: 'PUT', body: b }),
  setActive: (id: string, isActive: boolean) =>
    request<{ user: AdminUser; cancelledReservations: number }>(`/admin/users/${id}/active`, { method: 'PATCH', body: { isActive } }),
  resetPassword: (id: string) => request<{ temporaryPassword: string }>(`/admin/users/${id}/reset-password`, { method: 'POST' }),
  remove: (id: string) => request<{ success: true; cancelledReservations: number }>(`/admin/users/${id}`, { method: 'DELETE' }),
}

export const useUsers = (p: UserListParams) =>
  useQuery({ queryKey: [...userKeys.all, 'list', p], queryFn: ({ signal }) => usersApi.list(p, signal), placeholderData: keepPreviousData })

function useUserMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: userKeys.all }) })
}

export const useCreateUser = () => useUserMutation(usersApi.create)
export const useUpdateUser = () => useUserMutation(({ id, ...body }: { id: string; name: string; nimNip: string | null; role: Role }) => usersApi.update(id, body))
export const useSetActive = () => useUserMutation((v: { id: string; isActive: boolean }) => usersApi.setActive(v.id, v.isActive))
export const useResetPassword = () => useUserMutation(usersApi.resetPassword)
export const useDeleteUser = () => useUserMutation(usersApi.remove)
