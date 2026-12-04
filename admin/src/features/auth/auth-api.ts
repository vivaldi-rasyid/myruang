import { request } from '@/lib/http'

export type Role = 'STUDENT' | 'ADMIN'

export interface User {
  id: string
  name: string
  email: string
  nimNip: string | null
  role: Role
  isActive: boolean
  mustChangePassword: boolean
}

interface LoginResponse {
  accessToken: string
  refreshToken: string
  user: User
}

interface TokenPair {
  accessToken: string
  refreshToken: string
}

export const authApi = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email: email.trim(), password },
      auth: false,
    }),
  me: () => request<User>('/auth/me'),
  logout: (refreshToken: string) =>
    request<{ success: true }>('/auth/logout', { method: 'POST', body: { refreshToken }, auth: false }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<TokenPair>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    }),
}
