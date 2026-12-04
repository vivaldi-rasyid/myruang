import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { makeTestRouter, Providers } from '@/app'
import { adminUser, err, mockApi, type Call } from '@/test/mock-api'
import { emptyRoomForm, validateRoom } from './room-form-dialog'
import { qrFileName } from './room-utils'

const B1 = { id: 'b1', name: 'Gedung Tult', code: 'TULT', address: null, roomCount: 2 }
const FAC = [
  { id: 'f1', name: 'Proyektor', icon: 'projector' },
  { id: 'f2', name: 'AC', icon: 'snowflake' },
]

const room = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  number: '301',
  name: 'Ruang Kelas 301',
  floor: 3,
  capacity: 40,
  building: { id: 'b1', name: 'Gedung Tult', code: 'TULT' },
  facilities: [{ id: 'f1', name: 'Proyektor', icon: 'projector', quantity: 1 }],
  thumbnail: null,
  status: { status: 'AVAILABLE', source: null, since: null, until: null },
  isActive: true,
  qrCode: 'MRQ-abc123def456',
  ...over,
})
const detail = (over: Record<string, unknown> = {}) => ({
  ...room(),
  building: { ...B1, address: null },
  description: 'Ruang kuliah',
  images: [{ id: 'i1', url: '/uploads/rooms/r1/a.jpg', sortOrder: 0 }],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over,
})
const page = (data: unknown[], total = data.length) => ({
  data,
  meta: { page: 1, pageSize: 10, total, totalPages: Math.max(1, Math.ceil(total / 10)) },
})

/** Handler dasar: sesi admin valid + gedung/fasilitas; `extra` menangani rute ruangan. */
function setup(extra: (c: Call) => { status?: number; body?: unknown } | undefined) {
  localStorage.setItem('myruang.admin.refreshToken', 'r0')
  const calls = mockApi((c) => {
    if (c.path === '/auth/refresh') return { body: { accessToken: 'acc', refreshToken: 'r1' } }
    if (c.path === '/auth/me') return { body: adminUser() }
    if (c.path === '/buildings') return { body: { data: [B1] } }
    if (c.path === '/facilities') return { body: { data: FAC } }
    return extra(c)
  })
  render(
    <Providers>
      <RouterProvider router={makeTestRouter('/rooms')} />
    </Providers>,
  )
  return calls
}

describe('daftar ruangan', () => {
  it('menampilkan baris, status berikon+label, dan memanggil API dengan urutan default', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/rooms') {
        return { body: page([room(), room({ id: 'r2', number: '302', name: null, status: { status: 'OCCUPIED', source: 'CHECKIN', since: null, until: null } }), room({ id: 'r3', number: '303', isActive: false })]) }
      }
    })
    expect(await screen.findByText('TULT 301')).toBeInTheDocument()
    expect(screen.getByText('Tersedia')).toBeInTheDocument()
    expect(screen.getByText('Terisi')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Nonaktif')).toBeInTheDocument()
    const list = calls.find((c) => c.path === '/admin/rooms')!
    expect(list.query.get('sort')).toBe('building')
    expect(list.query.get('pageSize')).toBe('10')
  })

  it('cari + filter gedung/status + urutan diteruskan ke API', async () => {
    const calls = setup((c) => (c.path === '/admin/rooms' ? { body: page([room()]) } : undefined))
    await screen.findByText('TULT 301')
    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: 'Cari ruangan' }), 'proyek')
    await user.selectOptions(screen.getByLabelText('Gedung'), 'TULT')
    await user.selectOptions(screen.getByLabelText('Status'), 'inactive')
    await user.selectOptions(screen.getByLabelText('Urutkan'), 'capacity:desc')
    await waitFor(() => {
      const last = calls.filter((c) => c.path === '/admin/rooms').at(-1)!
      expect(last.query.get('q')).toBe('proyek')
      expect(last.query.get('building')).toBe('TULT')
      expect(last.query.get('status')).toBe('inactive')
      expect(last.query.get('sort')).toBe('capacity')
      expect(last.query.get('order')).toBe('desc')
    })
  })

  it('hasil kosong karena filter → empty state + Reset filter', async () => {
    setup((c) => (c.path === '/admin/rooms' ? { body: page([]) } : undefined))
    const user = userEvent.setup()
    await screen.findByText('Belum ada ruangan')
    await user.type(screen.getByRole('searchbox', { name: 'Cari ruangan' }), 'zzz')
    expect(await screen.findByText('Ruangan tidak ditemukan')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset filter' }))
    expect(await screen.findByText('Belum ada ruangan')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Cari ruangan' })).toHaveValue('')
  })

  it('gagal memuat → pesan + Coba lagi memuat ulang', async () => {
    let fail = true
    setup((c) => {
      if (c.path !== '/admin/rooms') return undefined
      return fail ? { status: 400, body: err('BAD_REQUEST', 'Permintaan tidak valid.') } : { body: page([room()]) }
    })
    expect(await screen.findByText('Ruangan gagal dimuat')).toBeInTheDocument()
    fail = false
    await userEvent.setup().click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('TULT 301')).toBeInTheDocument()
  })

  it('paginasi: Berikutnya meminta halaman 2', async () => {
    const calls = setup((c) =>
      c.path === '/admin/rooms'
        ? { body: { data: [room()], meta: { page: Number(c.query.get('page')), pageSize: 10, total: 25, totalPages: 3 } } }
        : undefined,
    )
    await screen.findByText('TULT 301')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Berikutnya' }))
    await waitFor(() => expect(calls.filter((c) => c.path === '/admin/rooms').at(-1)!.query.get('page')).toBe('2'))
  })
})

describe('tambah ruangan', () => {
  it('validasi sisi klien lalu POST dengan payload benar + toast sukses', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/rooms' && c.method === 'GET') return { body: page([]) }
      if (c.path === '/admin/rooms' && c.method === 'POST') return { status: 201, body: detail() }
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Tambah ruangan' }))
    const dlg = await screen.findByRole('dialog', { name: 'Tambah ruangan' })

    await user.click(within(dlg).getByRole('button', { name: 'Simpan ruangan' }))
    expect(await within(dlg).findByText('Pilih gedung.')).toBeInTheDocument()
    expect(within(dlg).getByText('Nomor ruangan wajib diisi.')).toBeInTheDocument()
    expect(within(dlg).getByText('Kapasitas wajib diisi.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)

    await waitFor(() => expect(within(dlg).getByRole('option', { name: 'Gedung Tult (TULT)' })).toBeInTheDocument())
    await user.selectOptions(within(dlg).getByLabelText('Gedung'), 'b1')
    await user.type(within(dlg).getByLabelText('Nomor ruangan'), ' 301 ')
    await user.type(within(dlg).getByLabelText('Kapasitas (orang)'), '40')
    await user.click(await within(dlg).findByRole('checkbox', { name: 'Proyektor' }))
    await user.click(within(dlg).getByRole('button', { name: 'Simpan ruangan' }))

    expect(await screen.findByText('Ruangan ditambahkan.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const post = calls.find((c) => c.method === 'POST' && c.path === '/admin/rooms')!
    expect(post.body).toEqual({
      buildingId: 'b1',
      number: '301',
      name: null,
      floor: 1,
      capacity: 40,
      description: null,
      isActive: true,
      facilities: [{ facilityId: 'f1', quantity: 1 }],
    })
  })

  it('ROOM_NUMBER_TAKEN dari server → galat pada field nomor, dialog tetap terbuka', async () => {
    setup((c) => {
      if (c.path === '/admin/rooms' && c.method === 'GET') return { body: page([]) }
      if (c.path === '/admin/rooms' && c.method === 'POST') return { status: 409, body: err('ROOM_NUMBER_TAKEN', 'Nomor sudah dipakai.') }
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Tambah ruangan' }))
    const dlg = await screen.findByRole('dialog')
    await waitFor(() => expect(within(dlg).getByRole('option', { name: 'Gedung Tult (TULT)' })).toBeInTheDocument())
    await user.selectOptions(within(dlg).getByLabelText('Gedung'), 'b1')
    await user.type(within(dlg).getByLabelText('Nomor ruangan'), '301')
    await user.type(within(dlg).getByLabelText('Kapasitas (orang)'), '40')
    await user.click(within(dlg).getByRole('button', { name: 'Simpan ruangan' }))
    expect(await within(dlg).findByText('Nomor ruangan sudah dipakai di gedung ini.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('Esc menutup dialog', async () => {
    setup((c) => (c.path === '/admin/rooms' ? { body: page([]) } : undefined))
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Tambah ruangan' }))
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('edit ruangan & foto', () => {
  const routes = (calls?: { put?: Call[] }) => (c: Call) => {
    if (c.path === '/admin/rooms' && c.method === 'GET') return { body: page([room()]) }
    if (c.path === '/admin/rooms/r1' && c.method === 'GET') return { body: detail() }
    if (c.path === '/admin/rooms/r1' && c.method === 'PUT') {
      calls?.put?.push(c)
      return { body: detail() }
    }
    if (c.path === '/admin/rooms/r1/images' && c.method === 'POST') return { status: 201, body: { id: 'i2', url: '/uploads/rooms/r1/b.png', sortOrder: 1 } }
    if (c.path === '/admin/rooms/r1/images/i1' && c.method === 'DELETE') return { body: { success: true } }
  }

  it('memuat detail, mengganti kapasitas, PUT menyertakan seluruh fasilitas', async () => {
    const put: Call[] = []
    setup(routes({ put }))
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Edit TULT 301 — Ruang Kelas 301' }))
    const dlg = await screen.findByRole('dialog', { name: 'Edit ruangan' })
    const cap = await within(dlg).findByLabelText('Kapasitas (orang)')
    expect(cap).toHaveValue('40')
    expect(within(dlg).getByLabelText('Deskripsi (opsional)')).toHaveValue('Ruang kuliah')

    await user.clear(cap)
    await user.type(cap, '0')
    await user.click(within(dlg).getByRole('button', { name: 'Simpan perubahan' }))
    expect(await within(dlg).findByText('Kapasitas harus bilangan bulat 1–5000.')).toBeInTheDocument()
    expect(put).toHaveLength(0)

    await user.clear(cap)
    await user.type(cap, '50')
    await user.click(within(dlg).getByRole('button', { name: 'Simpan perubahan' }))
    expect(await screen.findByText('Perubahan ruangan disimpan.')).toBeInTheDocument()
    expect(put).toHaveLength(1)
    expect(put[0].body).toMatchObject({ capacity: 50, facilities: [{ facilityId: 'f1', quantity: 1 }] })
  })

  it('unggah foto: file valid dikirim multipart; file terlalu besar / format salah ditolak di klien', async () => {
    const calls = setup(routes())
    const user = userEvent.setup({ applyAccept: false })
    await user.click(await screen.findByRole('button', { name: /^Edit TULT 301/ }))
    const dlg = await screen.findByRole('dialog', { name: 'Edit ruangan' })
    const input = await within(dlg).findByLabelText('Pilih file foto', { selector: 'input' })

    await user.upload(input, new File(['x'], 'a.gif', { type: 'image/gif' }))
    expect(await within(dlg).findByText('Format foto harus JPG, PNG, atau WebP.')).toBeInTheDocument()

    const big = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 })
    await user.upload(input, big)
    expect(await within(dlg).findByText('Ukuran foto maksimal 5 MB.')).toBeInTheDocument()
    expect(calls.some((c) => c.path.endsWith('/images') && c.method === 'POST')).toBe(false)

    await user.upload(input, new File(['png'], 'ok.png', { type: 'image/png' }))
    expect(await screen.findByText('Foto ditambahkan.')).toBeInTheDocument()
    const up = calls.find((c) => c.path === '/admin/rooms/r1/images' && c.method === 'POST')!
    expect(up.body).toBeInstanceOf(FormData)
    expect((up.body as FormData).get('file')).toBeInstanceOf(File)
  })

  it('hapus foto memanggil DELETE', async () => {
    const calls = setup(routes())
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Edit TULT 301/ }))
    const dlg = await screen.findByRole('dialog', { name: 'Edit ruangan' })
    await user.click(await within(dlg).findByRole('button', { name: 'Hapus foto 1' }))
    expect(await screen.findByText('Foto dihapus.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/admin/rooms/r1/images/i1')).toBe(true)
  })
})

describe('hapus ruangan', () => {
  it('konfirmasi → DELETE → toast menyebut pemesanan yang dibatalkan', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/rooms' && c.method === 'GET') return { body: page([room()]) }
      if (c.path === '/admin/rooms/r1' && c.method === 'DELETE') return { body: { success: true, cancelledReservations: 2 } }
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Hapus TULT 301/ }))
    const dlg = await screen.findByRole('dialog', { name: 'Hapus ruangan?' })
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(within(dlg).getByRole('button', { name: 'Hapus ruangan' }))
    expect(await screen.findByText('Ruangan dihapus. 2 pemesanan mendatang dibatalkan.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Batal tidak memanggil API', async () => {
    const calls = setup((c) => (c.path === '/admin/rooms' ? { body: page([room()]) } : undefined))
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Hapus TULT 301/ }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Batal' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
  })

  it('galat server ditampilkan di dalam dialog', async () => {
    setup((c) => {
      if (c.path === '/admin/rooms' && c.method === 'GET') return { body: page([room()]) }
      if (c.method === 'DELETE') return { status: 404, body: err('NOT_FOUND', 'Ruangan tidak ditemukan.') }
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Hapus TULT 301/ }))
    const dlg = await screen.findByRole('dialog')
    await user.click(within(dlg).getByRole('button', { name: 'Hapus ruangan' }))
    expect(await within(dlg).findByText('Ruangan tidak ditemukan.')).toBeInTheDocument()
  })
})

describe('generator QR', () => {
  it('menampilkan QR (gambar PNG data-URL) + kode MRQ, tautan unduh bernama aman, tombol cetak', async () => {
    setup((c) => (c.path === '/admin/rooms' ? { body: page([room()]) } : undefined))
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Kode QR TULT 301/ }))
    const dlg = await screen.findByRole('dialog', { name: 'Kode QR ruangan' })
    const img = await within(dlg).findByRole('img', { name: 'Kode QR untuk TULT 301 — Ruang Kelas 301' })
    expect(img.getAttribute('src')).toMatch(/^data:image\/png;base64,/)
    expect(within(dlg).getByText('MRQ-abc123def456')).toBeInTheDocument()
    const dl = within(dlg).getByRole('link', { name: 'Unduh PNG' })
    expect(dl).toHaveAttribute('download', 'qr-TULT-301.png')
    expect(within(dlg).getByRole('button', { name: 'Cetak' })).toBeEnabled()
  })
})

describe('validateRoom / util', () => {
  it('batas skema backend', () => {
    const ok = { ...emptyRoomForm(), buildingId: 'b', number: 'A1', capacity: '10' }
    expect(validateRoom(ok).input).toMatchObject({ number: 'A1', capacity: 10, floor: 1, name: null })
    expect(validateRoom({ ...ok, floor: '51' }).errors.floor).toBeDefined()
    expect(validateRoom({ ...ok, floor: '-3' }).errors.floor).toBeDefined()
    expect(validateRoom({ ...ok, floor: '1.5' }).errors.floor).toBeDefined()
    expect(validateRoom({ ...ok, capacity: '5001' }).errors.capacity).toBeDefined()
    expect(validateRoom({ ...ok, number: 'x'.repeat(21) }).errors.number).toBeDefined()
    expect(validateRoom({ ...ok, facilities: { f1: '0' } }).errors.facilities).toBeDefined()
  })

  it('nama berkas QR disanitasi', () => {
    expect(qrFileName({ building: { id: '', name: '', code: 'TU/LT' }, number: '3 01' })).toBe('qr-TU-LT-3-01.png')
  })
})
