// Unit 9.2 — audit a11y otomatis (axe-core) pada halaman admin & dialog utama.
// Catatan: jsdom tidak menghitung layout/warna → aturan `color-contrast` dimatikan (diuji manual/Lighthouse di 9.4).
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'
import { renderAdmin } from '@/test/render-app'

const empty = { data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 } }
const generic = (c: { path: string }) => {
  if (c.path === '/admin/dashboard') return { body: { rooms: { total: 0, available: 0, occupied: 0, reserved: 0 }, sessionsToday: 0, activeSessions: 0, pendingReports: 0, openAnomalies: 0, last7Days: [], recentReports: [] } }
  if (c.path === '/buildings' || c.path === '/facilities') return { body: { data: [] } }
  if (c.path === '/admin/moderation') return { body: { ...empty, counts: { pending: 0, valid: 0, invalid: 0, openAnomalies: 0 } } }
  if (c.path === '/admin/calendars') return { body: { data: [] } }
  if (c.path === '/admin/reports/utilization') return { body: { range: { from: '2026-11-01', to: '2026-11-30', days: 30 }, kpi: { sessions: 3, hoursUsed: 4.5, avgDurationMin: 90, uniqueUsers: 2, rooms: 1, utilizationRate: 0.1 }, byRoom: [{ roomId: 'r1', label: 'GA 101', sessions: 3, hoursUsed: 4.5 }], byDay: [{ date: '2026-11-02', sessions: 3, hoursUsed: 4.5 }], heatmap: [{ dow: 0, hour: 9, sessions: 3 }], table: { data: [{ date: '2026-11-02', checkedInAt: '2026-11-02T02:00:00.000Z', room: 'GA 101', purpose: null, user: 'Aulia', durationMin: 90 }], meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 } } } }
  if (c.path.startsWith('/admin/')) return { body: empty }
  return undefined
}

async function violations(): Promise<string[]> {
  const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
  return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)
}

describe('a11y otomatis (axe)', () => {
  const pages: [string, string, RegExp][] = [
    ['Dashboard', '/', /Dashboard/],
    ['Ruangan', '/rooms', /Ruangan/],
    ['Moderasi', '/moderation', /Moderasi/],
    ['Akun', '/accounts', /Akun/],
    ['Laporan', '/reports', /Laporan/],
    ['Kalender', '/calendar', /Kalender/],
    ['Audit log', '/audit-log', /Audit/],
  ]
  for (const [name, path, heading] of pages) {
    it(`${name}: tanpa pelanggaran axe`, async () => {
      renderAdmin(path, generic)
      await screen.findByRole('heading', { name: heading, level: 1 })
      await new Promise((r) => setTimeout(r, 50))
      expect(await violations()).toEqual([])
    })
  }

  it('dialog Tambah ruangan & Tambah akun: tanpa pelanggaran axe', async () => {
    const u = userEvent.setup()
    renderAdmin('/rooms', (c) => (c.path === '/buildings' ? { body: { data: [{ id: 'b1', name: 'Gedung A', code: 'GA', address: null, roomCount: 1 }] } } : generic(c)))
    await u.click(await screen.findByRole('button', { name: 'Tambah ruangan' }))
    await screen.findByRole('dialog', { name: 'Tambah ruangan' })
    expect(await violations()).toEqual([])
  })
  it('dialog Tambah akun: tanpa pelanggaran axe', async () => {
    const u = userEvent.setup()
    renderAdmin('/accounts', generic)
    await u.click(await screen.findByRole('button', { name: 'Tambah akun' }))
    await screen.findByRole('dialog', { name: 'Tambah akun' })
    expect(await violations()).toEqual([])
  })
})
