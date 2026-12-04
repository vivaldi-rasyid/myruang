import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { makeTestRouter, Providers } from '@/app'
import { adminUser, err, mockApi, type Call } from '@/test/mock-api'
import { validateUser } from './account-dialogs'

const user = (over: Record<string, unknown> = {}) => ({
  id: 's1',
  name: 'Budi Santoso',
  email: 'budi@student.telkomuniversity.ac.id',
  nimNip: '1301200001',
  role: 'STUDENT',
  isActive: true,
  mustChangePassword: false,
  lastLoginAt: '2026-12-07T03:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  ...over,
})
const page = (data: unknown[]) => ({ data, meta: { page: 1, pageSize: 10, total: data.length, totalPages: 1 } })

function setup(extra: (c: Call) => { status?: number; body?: unknown } | undefined) {
  localStorage.setItem('myruang.admin.refreshToken', 'r0')
  const calls = mockApi((c) => {
    if (c.path === '/auth/refresh') return { body: { accessToken: 'acc', refreshToken: 'r1' } }
    if (c.path === '/auth/me') return { body: adminUser() }
    return extra(c)
  })
  render(
    <Providers>
      <RouterProvider router={makeTestRouter('/accounts')} />
    </Providers>,
  )
  return calls
}

const base = (c: Call) => (c.path === '/admin/users' && c.method === 'GET' ? { body: page([user(), adminUser({ lastLoginAt: null, createdAt: 'x' })]) } : undefined)

describe('daftar akun', () => {
  it('menampilkan peran & status (teks), akun sendiri tanpa tombol nonaktif/hapus', async () => {
    setup(base)
    expect(await screen.findByText('Budi Santoso')).toBeInTheDocument()
    expect(screen.getByText('(Anda)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nonaktifkan Budi Santoso' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nonaktifkan Admin Fasilitas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hapus Admin Fasilitas' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset kata sandi Admin Fasilitas' })).toBeInTheDocument()
  })

  it('tab peran, cari, dan status diteruskan ke API', async () => {
    const calls = setup(base)
    await screen.findByText('Budi Santoso')
    const u = userEvent.setup()
    await u.click(screen.getByRole('tab', { name: 'Admin' }))
    await u.type(screen.getByRole('searchbox', { name: 'Cari akun' }), 'budi')
    await u.selectOptions(screen.getByLabelText('Status akun'), 'inactive')
    await waitFor(() => {
      const last = calls.filter((c) => c.path === '/admin/users').at(-1)!
      expect(last.query.get('role')).toBe('ADMIN')
      expect(last.query.get('q')).toBe('budi')
      expect(last.query.get('status')).toBe('inactive')
    })
  })

  it('kosong karena filter → Reset filter; galat → Coba lagi', async () => {
    let fail = true
    setup((c) => {
      if (c.path !== '/admin/users') return undefined
      if (fail) return { status: 400, body: err('BAD_REQUEST', 'x') }
      return { body: page([]) }
    })
    expect(await screen.findByText('Akun gagal dimuat')).toBeInTheDocument()
    fail = false
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('Belum ada akun')).toBeInTheDocument()
    await u.type(screen.getByRole('searchbox', { name: 'Cari akun' }), 'zzz')
    expect(await screen.findByText('Akun tidak ditemukan')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Reset filter' }))
    expect(await screen.findByText('Belum ada akun')).toBeInTheDocument()
  })
})

describe('tambah & edit akun', () => {
  it('validasi klien, POST tanpa sandi → sandi sementara ditampilkan sekali', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/users' && c.method === 'POST') return { status: 201, body: { user: user({ id: 's2', name: 'Sinta' }), temporaryPassword: 'Tmp-Pass-123' } }
      return base(c)
    })
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Tambah akun' }))
    const dlg = await screen.findByRole('dialog', { name: 'Tambah akun' })
    await u.click(within(dlg).getByRole('button', { name: 'Simpan akun' }))
    expect(await within(dlg).findByText('Nama minimal 2 karakter.')).toBeInTheDocument()
    expect(within(dlg).getByText('Format email tidak valid.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)

    await u.type(within(dlg).getByLabelText('Nama lengkap'), ' Sinta ')
    await u.type(within(dlg).getByLabelText('Email'), 'sinta@student.telkomuniversity.ac.id')
    await u.click(within(dlg).getByRole('button', { name: 'Simpan akun' }))

    const temp = await screen.findByRole('dialog', { name: 'Kata sandi sementara' })
    expect(within(temp).getByTestId('temp-password')).toHaveTextContent('Tmp-Pass-123')
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ name: 'Sinta', email: 'sinta@student.telkomuniversity.ac.id', role: 'STUDENT' })
    await u.click(within(temp).getByRole('button', { name: 'Selesai' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('galat domain email dari server → pada field Email', async () => {
    setup((c) => {
      if (c.path === '/admin/users' && c.method === 'POST') return { status: 400, body: err('ADMIN_EMAIL_DOMAIN', 'Admin wajib memakai email staf.') }
      return base(c)
    })
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Tambah akun' }))
    const dlg = await screen.findByRole('dialog')
    await u.type(within(dlg).getByLabelText('Nama lengkap'), 'Rani')
    await u.type(within(dlg).getByLabelText('Email'), 'rani@gmail.com')
    await u.selectOptions(within(dlg).getByLabelText('Peran'), 'ADMIN')
    await u.click(within(dlg).getByRole('button', { name: 'Simpan akun' }))
    expect(await within(dlg).findByText('Admin wajib memakai email staf.')).toBeInTheDocument()
  })

  it('edit: email terkunci, PUT nama/NIM/peran', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/users/s1' && c.method === 'PUT') return { body: user() }
      return base(c)
    })
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Edit Budi Santoso' }))
    const dlg = await screen.findByRole('dialog', { name: 'Edit akun' })
    expect(within(dlg).getByLabelText('Email')).toBeDisabled()
    const name = within(dlg).getByLabelText('Nama lengkap')
    await u.clear(name)
    await u.type(name, 'Budi S.')
    await u.click(within(dlg).getByRole('button', { name: 'Simpan perubahan' }))
    expect(await screen.findByText('Perubahan akun disimpan.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ name: 'Budi S.', nimNip: '1301200001', role: 'STUDENT' })
  })
})

describe('aksi akun', () => {
  it('nonaktifkan → konfirmasi → PATCH active=false, toast menyebut pemesanan batal', async () => {
    const calls = setup((c) => {
      if (c.path === '/admin/users/s1/active') return { body: { user: user({ isActive: false }), cancelledReservations: 2 } }
      return base(c)
    })
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Nonaktifkan Budi Santoso' }))
    const dlg = await screen.findByRole('dialog', { name: 'Nonaktifkan akun?' })
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
    await u.click(within(dlg).getByRole('button', { name: 'Nonaktifkan' }))
    expect(await screen.findByText('Akun dinonaktifkan. 2 pemesanan mendatang dibatalkan.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ isActive: false })
  })

  it('reset kata sandi → konfirmasi → sandi sementara tampil', async () => {
    setup((c) => (c.path === '/admin/users/s1/reset-password' ? { body: { temporaryPassword: 'Reset-999' } } : base(c)))
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Reset kata sandi Budi Santoso' }))
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reset kata sandi' }))
    expect(await screen.findByTestId('temp-password')).toHaveTextContent('Reset-999')
  })

  it('hapus → DELETE; galat server (admin terakhir) tampil di dialog', async () => {
    let fail = true
    const calls = setup((c) => {
      if (c.path === '/admin/users/s1' && c.method === 'DELETE')
        return fail ? { status: 409, body: err('LAST_ADMIN', 'Tidak boleh menghapus admin aktif terakhir.') } : { body: { success: true, cancelledReservations: 0 } }
      return base(c)
    })
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Hapus Budi Santoso' }))
    const dlg = await screen.findByRole('dialog', { name: 'Hapus akun?' })
    await u.click(within(dlg).getByRole('button', { name: 'Hapus akun' }))
    expect(await within(dlg).findByText('Tidak boleh menghapus admin aktif terakhir.')).toBeInTheDocument()
    fail = false
    await u.click(within(dlg).getByRole('button', { name: 'Hapus akun' }))
    expect(await screen.findByText('Akun dihapus.')).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(2)
  })
})

describe('validateUser', () => {
  const ok = { name: 'Ab', email: 'a@b.co', nimNip: '', role: 'STUDENT' as const, password: '' }
  it('batas skema backend', () => {
    expect(validateUser(ok, false)).toEqual({})
    expect(validateUser({ ...ok, nimNip: 'a b' }, false).nimNip).toBeDefined()
    expect(validateUser({ ...ok, password: 'abcdefgh' }, false).password).toBeDefined()
    expect(validateUser({ ...ok, password: 'abcd1234' }, false)).toEqual({})
    expect(validateUser({ ...ok, email: '' }, true)).toEqual({})
  })
})
