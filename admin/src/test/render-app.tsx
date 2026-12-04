import { render } from '@testing-library/react'
import { RouterProvider } from 'react-router-dom'
import { makeTestRouter, Providers } from '@/app'
import { adminUser, mockApi, type Call } from './mock-api'

type Reply = { status?: number; body?: unknown } | undefined

/** Sesi admin valid + rute buatan tes (`extra`); merender aplikasi pada `path`. */
export function renderAdmin(path: string, extra: (c: Call) => Reply) {
  localStorage.setItem('myruang.admin.refreshToken', 'r0')
  const calls = mockApi((c) => {
    if (c.path === '/auth/refresh') return { body: { accessToken: 'acc', refreshToken: 'r1' } }
    if (c.path === '/auth/me') return { body: adminUser() }
    return extra(c)
  })
  render(
    <Providers>
      <RouterProvider router={makeTestRouter(path)} />
    </Providers>,
  )
  return calls
}
