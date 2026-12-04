import { LogOut, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { BrandLogo } from "@/components/ui/brand-logo"
import { cn } from '@/lib/cn'
import { NAV_ITEMS, titleFor } from './nav'

export function initialsOf(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean)
  if (p.length === 0) return '?'
  if (p.length === 1) return p[0][0].toUpperCase()
  return (p[0][0] + p[p.length - 1][0]).toUpperCase()
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <BrandLogo size={36} className="px-2" />
      <nav aria-label="Menu utama" className="flex-1">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                    isActive ? 'bg-brand-subtle text-brand' : 'text-text-secondary hover:bg-bg-subtle hover:text-text',
                  )
                }
              >
                <Icon aria-hidden className="size-5" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <button
        type="button"
        onClick={async () => {
          await logout()
          navigate('/login', { replace: true })
        }}
        className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-text-secondary hover:bg-bg-subtle hover:text-text"
      >
        <LogOut aria-hidden className="size-5" />
        Keluar
      </button>
    </div>
  )
}

/** Kerangka halaman admin: Sidebar (≥1024px tetap; di bawahnya laci) + Topbar. */
export function AppLayout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const title = titleFor(pathname)

  return (
    <div className="min-h-screen bg-bg-subtle">
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-bg focus:px-3 focus:py-2">
        Lewati ke konten
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border bg-bg lg:block">
        <SidebarContent />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-overlay" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-60 bg-bg shadow-lg">
            <button
              type="button"
              aria-label="Tutup menu"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-3 grid size-10 place-items-center rounded-md text-text-secondary hover:bg-bg-subtle"
            >
              <X aria-hidden className="size-5" />
            </button>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-bg px-4 lg:px-8">
          <button
            type="button"
            aria-label="Buka menu"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-md text-text hover:bg-bg-subtle lg:hidden"
          >
            <Menu aria-hidden className="size-5" />
          </button>
          <h1 className="flex-1 truncate font-heading text-xl font-bold">{title}</h1>
          {user && (
            <div className="flex items-center gap-2.5" aria-label={`Masuk sebagai ${user.name}`}>
              <div aria-hidden className="grid size-8 place-items-center rounded-full bg-brand-subtle text-xs font-semibold text-brand">
                {initialsOf(user.name)}
              </div>
              <span className="hidden text-sm font-medium sm:inline">{user.name}</span>
            </div>
          )}
        </header>
        <main id="konten" tabIndex={-1} className="p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
