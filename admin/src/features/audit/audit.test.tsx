import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { err } from '@/test/mock-api'
import { renderAdmin } from '@/test/render-app'

const log = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  createdAt: '2026-12-08T03:00:00.000Z',
  actor: { id: 'u1', name: 'Admin Fasilitas', email: 'admin.fasilitas@telkomuniversity.ac.id' },
  action: 'room.update',
  entityType: 'Room',
  entityId: 'r1',
  before: { capacity: 30 },
  after: { capacity: 40 },
  ip: '10.0.0.1',
  ...over,
})
const page = (data: unknown[]) => ({ data, meta: { page: 1, pageSize: 20, total: data.length, totalPages: 1 } })

describe('audit log', () => {
  it('daftar dengan label Indonesia; detail memuat sebelum/sesudah, IP, ID log', async () => {
    renderAdmin('/audit-log', (c) => (c.path === '/admin/audit-logs' ? { body: page([log(), log({ id: 'l2', action: 'auth.login_failed', actor: null })]) } : undefined))
    expect(await screen.findByText('Ruangan diubah')).toBeInTheDocument()
    expect(screen.getByText('Login gagal')).toBeInTheDocument()
    await userEvent.setup().click(screen.getAllByRole('button', { name: /Lihat/ })[0])
    const dlg = await screen.findByRole('dialog', { name: 'Detail audit log' })
    expect(within(dlg).getByText('10.0.0.1')).toBeInTheDocument()
    expect(within(dlg).getByText('l1')).toBeInTheDocument()
    expect(dlg).toHaveTextContent('"capacity": 30')
    expect(dlg).toHaveTextContent('"capacity": 40')
  })

  it('filter jenis aktivitas & tanggal diteruskan; kosong → Reset filter', async () => {
    const calls = renderAdmin('/audit-log', (c) => (c.path === '/admin/audit-logs' ? { body: page(c.query.get('action') ? [] : [log()]) } : undefined))
    await screen.findByText('Ruangan diubah')
    const u = userEvent.setup()
    await u.selectOptions(screen.getByLabelText('Jenis aktivitas'), 'user.')
    expect(await screen.findByText('Tidak ada catatan yang cocok')).toBeInTheDocument()
    await waitFor(() => expect(calls.filter((c) => c.path === '/admin/audit-logs').at(-1)!.query.get('action')).toBe('user.'))
    await u.click(screen.getByRole('button', { name: 'Reset filter' }))
    expect(await screen.findByText('Ruangan diubah')).toBeInTheDocument()
  })

  it('galat → Coba lagi', async () => {
    let fail = true
    renderAdmin('/audit-log', (c) => (c.path === '/admin/audit-logs' ? (fail ? { status: 400, body: err('BAD_REQUEST', 'x') } : { body: page([log()]) }) : undefined))
    expect(await screen.findByText('Audit log gagal dimuat')).toBeInTheDocument()
    fail = false
    await userEvent.setup().click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('Ruangan diubah')).toBeInTheDocument()
  })
})
