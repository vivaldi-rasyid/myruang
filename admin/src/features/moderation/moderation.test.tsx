import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { makeTestRouter, Providers } from '@/app'
import { adminUser, err, mockApi, type Call } from '@/test/mock-api'

const report = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  code: 'RP-00001',
  category: 'STATUS_MISMATCH',
  description: 'Ruangan kosong tapi tampil Terisi',
  photoUrl: '/uploads/reports/a.jpg',
  claimedStatus: 'AVAILABLE',
  status: 'PENDING',
  adminNote: null,
  room: { id: 'r1', number: '301', name: null, floor: 3, building: { id: 'b1', name: 'Gedung Tult', code: 'TULT' } },
  createdAt: '2026-12-08T03:00:00.000Z',
  reviewedAt: null,
  author: { id: 'u9', name: 'Budi Santoso', nimNip: '1301200001' },
  reviewedBy: null,
  ...over,
})
const counts = { pending: 2, valid: 5, invalid: 1, openAnomalies: 1 }
const page = (data: unknown[]) => ({ data, meta: { page: 1, pageSize: 10, total: data.length, totalPages: 1 }, counts })
const anomaly = {
  id: 'a1',
  type: 'LONG_DURATION',
  detail: 'Durasi 5 jam',
  room: report().room,
  reservation: { id: 'x', code: 'MR-1', startsAt: '2026-12-08T01:00:00.000Z', endsAt: '2026-12-08T06:00:00.000Z', user: { id: 'u9', name: 'Budi Santoso' } },
  createdAt: '2026-12-08T06:00:00.000Z',
  resolvedAt: null,
}

function setup(extra: (c: Call) => { status?: number; body?: unknown } | undefined) {
  localStorage.setItem('myruang.admin.refreshToken', 'r0')
  const calls = mockApi((c) => {
    if (c.path === '/auth/refresh') return { body: { accessToken: 'acc', refreshToken: 'r1' } }
    if (c.path === '/auth/me') return { body: adminUser() }
    return extra(c)
  })
  render(
    <Providers>
      <RouterProvider router={makeTestRouter('/moderation')} />
    </Providers>,
  )
  return calls
}

const queue = (items: unknown[]) => (c: Call) => {
  if (c.path === '/admin/moderation') return { body: page(c.query.get('tab') === 'history' ? [] : items) }
}

describe('moderasi laporan', () => {
  it('daftar menunggu + hitungan tab; detail muncul saat dipilih, termasuk foto bukti', async () => {
    setup(queue([report(), report({ id: 'p2', code: 'RP-00002', category: 'CLEANLINESS', claimedStatus: 'OCCUPIED' })]))
    const list = await screen.findByRole('list', { name: 'Daftar laporan' })
    expect(await within(list).findByText(/RP-00001/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Crowdsourcing/ })).toHaveTextContent('2')
    expect(screen.getByRole('tab', { name: /Anomali/ })).toHaveTextContent('1')
    expect(screen.getByText('Pilih laporan untuk melihat detail dan menandainya.')).toBeInTheDocument()

    await userEvent.setup().click(within(list).getByText(/RP-00001/))
    const panel = await screen.findByRole('region', { name: 'Detail laporan RP-00001' })
    expect(within(panel).getByRole('img', { name: 'Foto bukti laporan RP-00001' })).toBeInTheDocument()
    expect(within(panel).getByText('Budi Santoso (1301200001)')).toBeInTheDocument()
    expect(within(panel).getByText('Tersedia')).toBeInTheDocument()
  })

  it('Valid: POST /valid dengan catatan, toast menyebut koreksi status', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/reports/p1/valid') return { body: { report: report({ status: 'VALID' }), statusApplied: true } }
      return queue([report()])(c)
    })
    const user = userEvent.setup()
    await user.click(await screen.findByText(/RP-00001/))
    const panel = await screen.findByRole('region', { name: /Detail laporan/ })
    await user.type(within(panel).getByLabelText('Catatan admin (opsional)'), 'Sudah dicek')
    await user.click(within(panel).getByRole('button', { name: 'Valid' }))
    expect(await screen.findByText('Laporan RP-00001 valid. Status ruangan dikoreksi.')).toBeInTheDocument()
    expect(calls.find((c) => c.path === '/admin/reports/p1/valid')!.body).toEqual({ note: 'Sudah dicek' })
  })

  it('Tidak valid: alasan wajib (validasi klien), lalu POST /invalid', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/reports/p1/invalid') return { body: { report: report({ status: 'INVALID' }), statusApplied: false } }
      return queue([report()])(c)
    })
    const user = userEvent.setup()
    await user.click(await screen.findByText(/RP-00001/))
    await user.click(within(await screen.findByRole('region', { name: /Detail laporan/ })).getByRole('button', { name: 'Tidak valid' }))
    const dlg = await screen.findByRole('dialog', { name: 'Tandai laporan tidak valid' })
    await user.click(within(dlg).getByRole('button', { name: 'Tandai tidak valid' }))
    expect(await within(dlg).findByText('Alasan wajib diisi (minimal 3 karakter).')).toBeInTheDocument()
    expect(calls.some((c) => c.path.endsWith('/invalid'))).toBe(false)

    await user.type(within(dlg).getByLabelText('Alasan penolakan'), 'Foto tidak sesuai')
    await user.click(within(dlg).getByRole('button', { name: 'Tandai tidak valid' }))
    expect(await screen.findByText('Laporan RP-00001 ditandai tidak valid.')).toBeInTheDocument()
    expect(calls.find((c) => c.path.endsWith('/invalid'))!.body).toEqual({ reason: 'Foto tidak sesuai' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ALREADY_REVIEWED (admin lain lebih dulu) → toast galat', async () => {
    setup((c) => {
      if (c.path === '/admin/reports/p1/valid') return { status: 409, body: err('ALREADY_REVIEWED', 'Laporan sudah ditinjau admin lain.') }
      return queue([report()])(c)
    })
    const user = userEvent.setup()
    await user.click(await screen.findByText(/RP-00001/))
    await user.click(within(await screen.findByRole('region', { name: /Detail laporan/ })).getByRole('button', { name: 'Valid' }))
    expect(await screen.findByText('Laporan sudah ditinjau admin lain.')).toBeInTheDocument()
  })

  it('antrean kosong → "Semua laporan sudah ditinjau"; tab Riwayat meminta tab=history + filter hasil', async () => {
    const calls = setup(queue([]))
    expect(await screen.findByText('Semua laporan sudah ditinjau')).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Riwayat' }))
    expect(await screen.findByText('Belum ada riwayat tinjauan')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Hasil tinjauan'), 'INVALID')
    await waitFor(() => {
      const last = calls.filter((c) => c.path === '/admin/moderation').at(-1)!
      expect(last.query.get('tab')).toBe('history')
      expect(last.query.get('status')).toBe('INVALID')
    })
  })

  it('gagal memuat → Coba lagi', async () => {
    let fail = true
    setup((c) => (fail && c.path === '/admin/moderation' ? { status: 400, body: err('BAD_REQUEST', 'Permintaan tidak valid.') } : queue([report()])(c)))
    expect(await screen.findByText('Laporan gagal dimuat')).toBeInTheDocument()
    fail = false
    await userEvent.setup().click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText(/RP-00001/)).toBeInTheDocument()
  })

  it('tab Anomali: daftar + Tandai selesai memanggil resolve', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/anomalies') return { body: { data: [anomaly], meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 } } }
      if (c.path === '/admin/anomalies/a1/resolve') return { body: { success: true } }
      return queue([])(c)
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: /Anomali/ }))
    expect(await screen.findByRole('button', { name: /Tandai selesai/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Tandai selesai/ }))
    expect(await screen.findByText('Anomali ditandai selesai.')).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/admin/anomalies/a1/resolve' && c.method === 'POST')).toBe(true)
  })
})
