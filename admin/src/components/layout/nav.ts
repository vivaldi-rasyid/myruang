import {
  Calendar,
  ChartColumn,
  Flag,
  LayoutDashboard,
  ScrollText,
  Users,
  DoorOpen,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Unit roadmap yang mengisi halaman ini. */
  unit: string
}

/** 7 menu Sidebar (Figma 3.5: DPPL 5 area + Kalender + Audit log). */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, unit: '7D' },
  { to: '/rooms', label: 'Ruangan', icon: DoorOpen, unit: '7B' },
  { to: '/moderation', label: 'Moderasi', icon: Flag, unit: '7C' },
  { to: '/accounts', label: 'Akun', icon: Users, unit: '7C' },
  { to: '/reports', label: 'Laporan', icon: ChartColumn, unit: '7D' },
  { to: '/calendar', label: 'Kalender', icon: Calendar, unit: '7D' },
  { to: '/audit-log', label: 'Audit log', icon: ScrollText, unit: '7D' },
]

/** Judul halaman untuk Topbar dari path. */
export function titleFor(pathname: string): string {
  if (pathname === '/change-password') return 'Ubah kata sandi'
  const hit = NAV_ITEMS.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))
  return hit?.label ?? 'MyRuang'
}
