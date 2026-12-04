import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { makeTestRouter, Providers } from '@/app'
import { tokenStore } from '@/lib/token-store'
import { adminUser, err, mockApi } from '@/test/mock-api'
import { validateNewPassword } from './change-password-page'

const open = (path: string) => {
  const router = makeTestRouter(path)
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  )
  return router
}

const loginOk = (user = adminUser()) => ({
  body: { accessToken: 'acc', refreshToken: 'ref', tokenType: 'Bearer', expiresIn: 900, user },
})

describe('guard & sesi', () => {
  it('tanpa sesi → diarahkan ke Login', async () => {
    mockApi(() => undefined)
    const router = open('/rooms')
    expect(await screen.findByRole('heading', { name: 'Masuk sebagai admin' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('refresh token tersimpan → sesi dipulihkan (ADMIN) langsung ke Dashboard', async () => {
    tokenStore.set({ accessToken: '', refreshToken: 'r0' })
    tokenStore.clear()
    localStorage.setItem('myruang.admin.refreshToken', 'r0')
    mockApi((c) => {
      if (c.path === '/auth/refresh') return { body: { accessToken: 'acc', refreshToken: 'r1' } }
      if (c.path === '/auth/me') return { body: adminUser() }
    })
    open('/')
    expect(await screen.findByText('Selamat datang, Admin Fasilitas')).toBeInTheDocument()
    expect(tokenStore.getRefresh()).toBe('r1')
  })

  it('sesi tersimpan milik non-admin → dibersihkan, kembali ke Login', async () => {
    localStorage.setItem('myruang.admin.refreshToken', 'r0')
    mockApi((c) => {
      if (c.path === '/auth/refresh') return { body: { accessToken: 'acc', refreshToken: 'r1' } }
      if (c.path === '/auth/me') return { body: adminUser({ role: 'STUDENT' }) }
    })
    open('/')
    expect(await screen.findByRole('heading', { name: 'Masuk sebagai admin' })).toBeInTheDocument()
    expect(tokenStore.getRefresh()).toBeNull()
  })

  it('sandi sementara → dipaksa ke Ubah kata sandi', async () => {
    localStorage.setItem('myruang.admin.refreshToken', 'r0')
    mockApi((c) => {
      if (c.path === '/auth/refresh') return { body: { accessToken: 'acc', refreshToken: 'r1' } }
      if (c.path === '/auth/me') return { body: adminUser({ mustChangePassword: true }) }
    })
    const router = open('/rooms')
    expect(await screen.findByText(/kata sandi sementara/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/change-password')
  })
})

describe('Login', () => {
  it('validasi lokal tanpa memanggil API', async () => {
    const calls = mockApi(() => undefined)
    open('/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Masuk' }))
    expect(screen.getByText('Email wajib diisi')).toBeInTheDocument()
    expect(screen.getByText('Kata sandi wajib diisi')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('kredensial salah → banner', async () => {
    mockApi(() => ({ status: 401, body: err('INVALID_CREDENTIALS') }))
    open('/login')
    await userEvent.type(await screen.findByLabelText('Email kampus'), 'a@telkomuniversity.ac.id')
    await userEvent.type(screen.getByLabelText('Kata sandi'), 'salah123')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email atau kata sandi tidak sesuai')
  })

  it('akun mahasiswa ditolak: tidak ada token tersimpan, sesi dicabut', async () => {
    const calls = mockApi((c) => {
      if (c.path === '/auth/login') return loginOk(adminUser({ role: 'STUDENT' }))
      if (c.path === '/auth/logout') return { body: { success: true } }
    })
    open('/login')
    await userEvent.type(await screen.findByLabelText('Email kampus'), 's@student.telkomuniversity.ac.id')
    await userEvent.type(screen.getByLabelText('Kata sandi'), 'Rahasia123')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('khusus akun Admin')
    expect(tokenStore.getRefresh()).toBeNull()
    await waitFor(() => expect(calls.some((c) => c.path === '/auth/logout')).toBe(true))
  })

  it('admin berhasil masuk → Dashboard, 7 menu, logout kembali ke Login', async () => {
    const calls = mockApi((c) => {
      if (c.path === '/auth/login') return loginOk()
      if (c.path === '/auth/logout') return { body: { success: true } }
    })
    const router = open('/login')
    await userEvent.type(await screen.findByLabelText('Email kampus'), 'admin.fasilitas@telkomuniversity.ac.id')
    await userEvent.type(screen.getByLabelText('Kata sandi'), 'Rahasia123')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByText('Selamat datang, Admin Fasilitas')).toBeInTheDocument()
    expect(tokenStore.getAccess()).toBe('acc')

    const nav = screen.getByRole('navigation', { name: 'Menu utama' })
    const labels = within(nav).getAllByRole('link').map((a) => a.textContent)
    expect(labels).toEqual(['Dashboard', 'Ruangan', 'Moderasi', 'Akun', 'Laporan', 'Kalender', 'Audit log'])

    await userEvent.click(within(nav).getByRole('link', { name: 'Laporan' }))
    expect(await screen.findByRole('tab', { name: 'Pemanfaatan' })).toBeInTheDocument()

    await userEvent.click(screen.getAllByRole('button', { name: 'Keluar' })[0])
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(calls.some((c) => c.path === '/auth/logout')).toBe(true)
    expect(tokenStore.getRefresh()).toBeNull()
  })
})

describe('validateNewPassword', () => {
  it('mengikuti aturan backend', () => {
    expect(validateNewPassword('abc1')).toBe('Minimal 8 karakter')
    expect(validateNewPassword('abcdefgh')).toBe('Harus mengandung angka')
    expect(validateNewPassword('12345678')).toBe('Harus mengandung huruf')
    expect(validateNewPassword('abcdefg1')).toBeUndefined()
  })
})
