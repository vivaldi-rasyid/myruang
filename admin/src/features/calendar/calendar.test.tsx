import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { err } from '@/test/mock-api'
import { renderAdmin } from '@/test/render-app'

const cal = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  provider: 'MOCK',
  externalId: 'demo',
  name: 'Jadwal Kuliah',
  accountEmail: null,
  syncEnabled: true,
  syncIntervalMin: 15,
  syncStatus: 'OK',
  lastSyncAt: '2026-12-08T03:00:00.000Z',
  lastError: null,
  hasCredentials: false,
  rooms: [{ id: 'r1', number: '301', buildingCode: 'TULT' }],
  eventCount: 42,
  ...over,
})
const roomsPage = { data: [{ id: 'r1', number: '301', name: null, building: { id: 'b', name: 'T', code: 'TULT' } }, { id: 'r2', number: '302', name: null, building: { id: 'b', name: 'T', code: 'TULT' } }], meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 } }

describe('kalender', () => {
  it('belum ada kalender → empty state', async () => {
    renderAdmin('/calendar', (c) => (c.path === '/admin/calendars' ? { body: { data: [] } } : undefined))
    expect(await screen.findByText('Belum ada kalender terhubung')).toBeInTheDocument()
  })

  it('kartu: status, jumlah acara, ruangan; gagal sinkron menampilkan banner + pesan galat', async () => {
    renderAdmin('/calendar', (c) => (c.path === '/admin/calendars' ? { body: { data: [cal(), cal({ id: 'c2', name: 'Google X', provider: 'GOOGLE', syncStatus: 'FAILED', lastError: 'Token kedaluwarsa' })] } } : undefined))
    expect(await screen.findByText('Tersinkron')).toBeInTheDocument()
    expect(screen.getAllByText('42')).toHaveLength(2)
    expect(screen.getAllByText('TULT 301').length).toBeGreaterThan(0)
    expect(screen.getByText('Gagal sinkron')).toBeInTheDocument()
    expect(screen.getByText(/Token kedaluwarsa/)).toBeInTheDocument()
  })

  it('sinkronkan sekarang → POST sync, toast jumlah acara', async () => {
    const calls = renderAdmin('/calendar', (c) => {
      if (c.path === '/admin/calendars') return { body: { data: [cal()] } }
      if (c.path === '/admin/calendars/c1/sync') return { body: { ok: true, events: 50, calendar: cal() } }
    })
    await userEvent.setup().click(await screen.findByRole('button', { name: /Sinkronkan sekarang/ }))
    expect(await screen.findByText('Sinkron selesai: 50 acara.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.path === '/admin/calendars/c1/sync')).toBe(true)
  })

  it('sinkron gagal (ok=false) → toast galat', async () => {
    renderAdmin('/calendar', (c) => {
      if (c.path === '/admin/calendars') return { body: { data: [cal()] } }
      if (c.path === '/admin/calendars/c1/sync') return { body: { ok: false, events: 0, error: 'Google menolak token', calendar: cal() } }
    })
    await userEvent.setup().click(await screen.findByRole('button', { name: /Sinkronkan sekarang/ }))
    expect(await screen.findByText('Google menolak token')).toBeInTheDocument()
  })

  it('pemetaan: ruangan awal tercentang; simpan → PUT roomIds', async () => {
    const calls = renderAdmin('/calendar', (c) => {
      if (c.path === '/admin/calendars') return { body: { data: [cal()] } }
      if (c.path === '/admin/rooms') return { body: roomsPage }
      if (c.path === '/admin/calendars/c1/mappings') return { body: cal() }
    })
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /Pemetaan ruangan/ }))
    const dlg = await screen.findByRole('dialog')
    const r301 = await within(dlg).findByRole('checkbox', { name: /TULT 301/ })
    expect(r301).toBeChecked()
    await u.click(within(dlg).getByRole('checkbox', { name: /TULT 302/ }))
    await u.click(within(dlg).getByRole('button', { name: 'Simpan pemetaan' }))
    expect(await screen.findByText('Pemetaan disimpan.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PUT' && c.path.endsWith('/mappings'))!.body).toEqual({ roomIds: ['r1', 'r2'] })
  })

  it('hubungkan kalender tiruan: validasi lalu POST; Google wajib refresh token', async () => {
    const calls = renderAdmin('/calendar', (c) => {
      if (c.path === '/admin/calendars' && c.method === 'GET') return { body: { data: [] } }
      if (c.path === '/admin/calendars' && c.method === 'POST') return { status: 201, body: cal() }
    })
    const u = userEvent.setup()
    await u.click((await screen.findAllByRole('button', { name: 'Hubungkan kalender' }))[0])
    const dlg = await screen.findByRole('dialog', { name: 'Hubungkan kalender' })
    await u.click(within(dlg).getByRole('button', { name: 'Hubungkan' }))
    expect(await within(dlg).findByText('Nama minimal 2 karakter.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)

    await u.selectOptions(within(dlg).getByLabelText('Sumber kalender'), 'GOOGLE')
    await u.type(within(dlg).getByLabelText('Nama kalender'), 'Jadwal')
    await u.type(within(dlg).getByLabelText('ID kalender Google'), 'jadwal@group.calendar.google.com')
    await u.click(within(dlg).getByRole('button', { name: 'Hubungkan' }))
    expect(await within(dlg).findByText('Refresh token wajib untuk Google Calendar.')).toBeInTheDocument()

    await u.selectOptions(within(dlg).getByLabelText('Sumber kalender'), 'MOCK')
    await u.clear(within(dlg).getByLabelText('Nama kalender tiruan'))
    await u.type(within(dlg).getByLabelText('Nama kalender tiruan'), 'demo')
    await u.click(within(dlg).getByRole('button', { name: 'Hubungkan' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/admin/calendars')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ provider: 'MOCK', externalId: 'demo', name: 'Jadwal', syncIntervalMin: 15, roomIds: [] })
  })

  it('hapus kalender → konfirmasi → DELETE; galat tampil di dialog', async () => {
    let fail = true
    renderAdmin('/calendar', (c) => {
      if (c.path === '/admin/calendars' && c.method === 'GET') return { body: { data: [cal()] } }
      if (c.method === 'DELETE') return fail ? { status: 404, body: err('NOT_FOUND', 'Kalender tidak ditemukan.') } : { body: { success: true } }
    })
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: /^Hapus/ }))
    const dlg = await screen.findByRole('dialog', { name: 'Hapus kalender?' })
    await u.click(within(dlg).getByRole('button', { name: 'Hapus kalender' }))
    expect(await within(dlg).findByText('Kalender tidak ditemukan.')).toBeInTheDocument()
    fail = false
    await u.click(within(dlg).getByRole('button', { name: 'Hapus kalender' }))
    expect(await screen.findByText('Kalender dihapus.')).toBeInTheDocument()
  })
})
