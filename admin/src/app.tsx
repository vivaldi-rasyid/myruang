import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { createBrowserRouter, createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom'
import { AppLayout } from '@/components/layout/app-layout'
import { ApiError } from '@/lib/api-error'
import { AuthProvider } from '@/features/auth/auth-context'
import { ChangePasswordPage } from '@/features/auth/change-password-page'
import { GuestOnly, RequireAdmin } from '@/features/auth/guards'
import { LoginPage } from '@/features/auth/login-page'
import { AccountsPage } from '@/features/accounts/accounts-page'
import { ModerationPage } from '@/features/moderation/moderation-page'
import { RoomsPage } from '@/features/rooms/rooms-page'
import { ToastProvider } from '@/components/ui/toast'
import { DashboardPage } from "@/features/dashboard/dashboard-page"
import { AuditPage } from "@/features/audit/audit-page"
import { CalendarPage } from "@/features/calendar/calendar-page"
import { ReportsPage } from "@/features/reports/reports-page"
import { NotFoundPage } from '@/features/placeholder-pages'

export const routes: RouteObject[] = [
  { element: <GuestOnly />, children: [{ path: '/login', element: <LoginPage /> }] },
  {
    element: <RequireAdmin />,
    children: [
      { path: '/change-password', element: <ChangePasswordPage /> },
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'rooms', element: <RoomsPage /> },
          { path: 'moderation', element: <ModerationPage /> },
          { path: 'accounts', element: <AccountsPage /> },
          { path: "reports", element: <ReportsPage /> },
          { path: "calendar", element: <CalendarPage /> },
          { path: "audit-log", element: <AuditPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Jangan mengulang error klien (4xx); ulangi sekali untuk gangguan jaringan/5xx.
        retry: (count, err) => !(err instanceof ApiError && err.status !== null && err.status < 500) && count < 1,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export function Providers({ children, client }: { children: ReactNode; client?: QueryClient }) {
  const [qc] = useState(() => client ?? makeQueryClient())
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ToastProvider>{children}</ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export function App() {
  const [router] = useState(() => createBrowserRouter(routes))
  return (
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  )
}

/** Untuk tes: router memori dengan rute yang sama. */
export const makeTestRouter = (initial: string) => createMemoryRouter(routes, { initialEntries: [initial] })
