import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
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

describe('UserMenu profile link', () => {
  it('shows "Hồ sơ" to a member, pointing at /me/profile', async () => {
    const menu = await openMenu({ isAuthenticated: true, status: 'member', profile: { ten_hien_thi: 'Minh', vai_tro: 'USER' } })
    const link = menu.querySelector('a[href="/me/profile"]')
    expect(link).not.toBeNull()
    expect(link).toHaveTextContent('Hồ sơ')
  })

  it('does not show it to a guest', async () => {
    const menu = await openMenu({ isAuthenticated: false, status: 'guest', profile: null })
    expect(menu.querySelector('a[href="/me/profile"]')).toBeNull()
  })
})
