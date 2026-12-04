import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { err } from '@/test/mock-api'
import { renderAdmin } from '@/test/render-app'

const dash = (over: Record<string, unknown> = {}) => ({
  rooms: { total: 20, available: 12, occupied: 5, reserved: 3 },
  sessionsToday: 9,
  activeSessions: 2,
  pendingReports: 4,
  openAnomalies: 1,
  last7Days: [{ date: '2026-12-02', sessions: 3, hoursUsed: 4 }],
  recentReports: [{ id: 'p1', code: 'RP-00001', category: 'CLEANLINESS', status: 'PENDING', room: 'TULT 301', createdAt: '2026-12-08T03:00:00.000Z' }],
  ...over,
})

describe('dashboard', () => {
  it('KPI, tabel tren 7 hari aksesibel, laporan terbaru', async () => {
    renderAdmin('/', (c) => (c.path === '/admin/dashboard' ? { body: dash() } : undefined))
    expect(await screen.findByText('12 / 20')).toBeInTheDocument()
    expect(screen.getByText('3 dipesan · 5 terisi')).toBeInTheDocument()
    expect(screen.getByText('9')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Sesi 7 hari terakhir', hidden: true })).toBeInTheDocument()
    expect(screen.getByText(/RP-00001 · TULT 301/)).toBeInTheDocument()
    expect(screen.getByText('Menunggu')).toBeInTheDocument()
  })

  it('tanpa ruangan → empty state dengan tautan', async () => {
    renderAdmin('/', (c) => (c.path === '/admin/dashboard' ? { body: dash({ rooms: { total: 0, available: 0, occupied: 0, reserved: 0 } }) } : undefined))
    expect(await screen.findByText('Belum ada ruangan')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Kelola ruangan' })).toHaveAttribute('href', '/rooms')
  })

  it('galat → Coba lagi', async () => {
    let fail = true
    renderAdmin('/', (c) => (c.path === '/admin/dashboard' ? (fail ? { status: 400, body: err('BAD_REQUEST', 'x') } : { body: dash() }) : undefined))
    expect(await screen.findByText('Dashboard gagal dimuat')).toBeInTheDocument()
    fail = false
    await userEvent.setup().click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('12 / 20')).toBeInTheDocument()
  })
})
