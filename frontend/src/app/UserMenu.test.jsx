import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { AuthContext } from '../features/auth/AuthContext'
import UserMenu from './UserMenu'

async function openMenu(auth) {
  const router = createMemoryRouter([{ path: '/', element: <UserMenu /> }], { initialEntries: ['/'] })
  render(
    <AuthContext.Provider value={{ initializing: false, user: null, signOut: async () => {}, ...auth }}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  )
  await userEvent.click(screen.getByRole('button', { expanded: false }))
  return screen.getByRole('menu')
}

const adminLink = (menu) => menu.querySelector('a[href="/admin/reports"]')

describe('UserMenu logout errors', () => {
  it('handles an Auth/network rejection, shows feedback and allows another attempt', async () => {
    const signOut = vi.fn().mockRejectedValueOnce(new TypeError('Auth transport unavailable')).mockResolvedValueOnce(undefined)
    await openMenu({ isAuthenticated: true, profile: { ten_hien_thi: 'QA' }, signOut })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất', exact: true }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thể xác nhận đăng xuất hoàn tất. Vui lòng kiểm tra kết nối.')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { expanded: false }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất', exact: true }))
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
    expect(signOut).toHaveBeenCalledTimes(2)
  })

  it('does not report an error when logout succeeds', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined)
    await openMenu({ isAuthenticated: true, profile: { ten_hien_thi: 'QA' }, signOut })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất', exact: true }))
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})

describe('UserMenu admin link', () => {
  it('shows /admin/reports to an ADMIN', async () => {
    const menu = await openMenu({ isAuthenticated: true, status: 'member', profile: { ten_hien_thi: 'Hương', vai_tro: 'ADMIN' } })
    expect(adminLink(menu)).not.toBeNull()
  })

  it('hides it from a USER', async () => {
    const menu = await openMenu({ isAuthenticated: true, status: 'member', profile: { ten_hien_thi: 'Minh', vai_tro: 'USER' } })
    expect(adminLink(menu)).toBeNull()
  })

  it('hides it from a member whose profile has not loaded', async () => {
    const menu = await openMenu({ isAuthenticated: true, status: 'member', profile: null })
    expect(adminLink(menu)).toBeNull()
  })

  it('hides it from a guest, even with a stale ADMIN profile', async () => {
    const menu = await openMenu({ isAuthenticated: false, status: 'guest', profile: { vai_tro: 'ADMIN' } })
    expect(adminLink(menu)).toBeNull()
    expect(menu.querySelector('a[href="/login"]')).not.toBeNull()
  })
})
