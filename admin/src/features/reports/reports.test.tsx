import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { err } from '@/test/mock-api'
import { renderAdmin } from '@/test/render-app'
import { wibDate } from './reports-api'

const util = (over: Record<string, unknown> = {}) => ({
  range: { from: '2026-11-01', to: '2026-11-10', days: 10 },
  kpi: { sessions: 12, hoursUsed: 18.5, avgDurationMin: 92.5, uniqueUsers: 7, rooms: 4, utilizationRate: 0.4321 },
  byRoom: [{ roomId: 'r1', label: 'TULT 301', sessions: 8, hoursUsed: 12 }],
  byDay: [{ date: '2026-11-02', sessions: 3, hoursUsed: 5 }],
  heatmap: [{ dow: 0, hour: 9, sessions: 4 }, { dow: 1, hour: 14, sessions: 1 }],
  table: { data: [{ date: '2026-11-02', checkedInAt: '2026-11-02T02:00:00.000Z', room: 'TULT 301', purpose: 'Rapat BEM', user: 'Budi', durationMin: 120 }], meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 } },
  ...over,
})
const B = { id: 'b1', name: 'Gedung Tult', code: 'TULT', address: null, roomCount: 1 }

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }))
})

describe('wibDate', () => {
  it('menghitung tanggal WIB (UTC+7) dengan offset', () => {
    const t = Date.parse('2026-12-08T18:00:00Z') // = 9 Des 01:00 WIB
    expect(wibDate(0, t)).toBe('2026-12-09')
    expect(wibDate(-29, t)).toBe('2026-11-10')
  })
})

describe('laporan pemanfaatan', () => {
  it('KPI, tabel data grafik aksesibel, heatmap berangka, tabel penggunaan; rentang default 30 hari', async () => {
    const calls = renderAdmin('/reports', (c) => {
      if (c.path === '/buildings') return { body: { data: [B] } }
      if (c.path === '/admin/reports/utilization') return { body: util() }
    })
    expect(await screen.findByText('43%')).toBeInTheDocument()
    expect(screen.getByText('Total sesi').parentElement?.parentElement).toHaveTextContent('12')
    expect(screen.getByText('18,5')).toBeInTheDocument()
    const t = screen.getByRole('table', { name: 'Jam terpakai per ruangan (10 teratas)', hidden: true })
    expect(within(t).getByText('TULT 301')).toBeInTheDocument()
    expect(screen.getByLabelText('Senin 09:00, 4 sesi')).toHaveTextContent('4')
    expect(screen.getByText('Rapat BEM')).toBeInTheDocument()
    const u = calls.find((c) => c.path === '/admin/reports/utilization')!
    expect(u.query.get('to')).toBe(wibDate(0))
    expect(u.query.get('from')).toBe(wibDate(-29))
  })

  it('filter gedung diteruskan; periode tanpa sesi → "Tidak ada data"', async () => {
    const calls = renderAdmin('/reports', (c) => {
      if (c.path === '/buildings') return { body: { data: [B] } }
      if (c.path === '/admin/reports/utilization')
        return { body: util(c.query.get('buildingId') ? { kpi: { ...util().kpi, sessions: 0 }, byRoom: [], byDay: [], heatmap: [] } : {}) }
    })
    await screen.findByText('43%')
    await userEvent.setup().selectOptions(screen.getByLabelText('Gedung'), 'b1')
    expect(await screen.findByText('Tidak ada data pada periode ini')).toBeInTheDocument()
    expect(calls.filter((c) => c.path === '/admin/reports/utilization').at(-1)!.query.get('buildingId')).toBe('b1')
  })

  it('galat → Coba lagi', async () => {
    let fail = true
    renderAdmin('/reports', (c) => {
      if (c.path === '/buildings') return { body: { data: [B] } }
      if (c.path === '/admin/reports/utilization') return fail ? { status: 400, body: err('INVALID_RANGE', 'Rentang tidak valid.') } : { body: util() }
    })
    expect(await screen.findByText('Laporan gagal dimuat')).toBeInTheDocument()
    fail = false
    await userEvent.setup().click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('43%')).toBeInTheDocument()
  })

  it('tab Crowdsourcing menampilkan KPI + kategori berlabel Indonesia', async () => {
    renderAdmin('/reports', (c) => {
      if (c.path === '/buildings') return { body: { data: [B] } }
      if (c.path === '/admin/reports/utilization') return { body: util() }
      if (c.path === '/admin/reports/crowdsourcing')
        return {
          body: {
            range: { from: 'a', to: 'b', days: 1 },
            kpi: { total: 5, pending: 1, valid: 3, invalid: 1, validRate: 0.75 },
            byCategory: [{ category: 'FACILITY_DAMAGE', count: 3 }],
            byDay: [{ date: '2026-11-02', count: 2 }],
            topRooms: [{ roomId: 'r1', label: 'TULT 301', count: 3 }],
          },
        }
    })
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Crowdsourcing' }))
    expect(await screen.findByText('75%')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Laporan per kategori', hidden: true })).toHaveTextContent('Fasilitas rusak')
    expect(screen.getByText('Ruangan dengan laporan terbanyak')).toBeInTheDocument()
  })

  it('ekspor Excel: unduh dengan parameter format, PDF tidak ditawarkan', async () => {
    const calls = renderAdmin('/reports', (c) => {
      if (c.path === '/buildings') return { body: { data: [B] } }
      if (c.path === '/admin/reports/utilization') return { body: util() }
    })
    // Respons berkas: mock-api membungkus JSON; cukup memeriksa permintaan & penanganan galat/sukses.
    await screen.findByText('43%')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Ekspor/ }))
    expect(screen.getByText('PDF belum tersedia.')).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'CSV (.csv)' }))
    await waitFor(() => expect(calls.some((c) => c.path === '/admin/reports/utilization/export')).toBe(true))
    const e = calls.find((c) => c.path === '/admin/reports/utilization/export')!
    expect(e.query.get('format')).toBe('csv')
    expect(e.auth).toBe('Bearer acc')
  })
})
