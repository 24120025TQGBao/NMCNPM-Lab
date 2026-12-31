import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRequireMember } from './useRequireMember'
import { renderRoutes } from '../../test/renderWithAuth'

function Action({ onResult }) {
  const requireMember = useRequireMember()
  return <button type="button" onClick={() => onResult(requireMember())}>thích</button>
}

function setup(status, entry = '/posts/7') {
  const onResult = vi.fn()
  const router = renderRoutes(
    [
      { path: '/posts/:id', element: <Action onResult={onResult} /> },
      { path: '/login', element: <p>trang đăng nhập</p> },
    ],
    { authValue: { status }, initialEntry: entry },
  )
  return { onResult, router }
}

describe('useRequireMember', () => {
  it('returns true for a member and stays on the page', async () => {
    const { onResult, router } = setup('member')
    await userEvent.click(screen.getByRole('button', { name: 'thích' }))
    expect(onResult).toHaveBeenCalledWith(true)
    expect(router.state.location.pathname).toBe('/posts/7')
  })

  it('sends a guest to login with the current page as redirectTo and returns false', async () => {
    const { onResult, router } = setup('guest')
    await userEvent.click(screen.getByRole('button', { name: 'thích' }))
    expect(onResult).toHaveBeenCalledWith(false)
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?redirectTo=%2Fposts%2F7')
  })

  it('keeps the query string in redirectTo', async () => {
    const { router } = setup('guest', '/posts/7?comment=15&x=a%20b')
    await userEvent.click(screen.getByRole('button', { name: 'thích' }))
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    const redirectTo = new URLSearchParams(router.state.location.search).get('redirectTo')
    expect(redirectTo).toBe('/posts/7?comment=15&x=a%20b')
  })

  it('treats a blocked account like a guest', async () => {
    const { onResult } = setup('blocked')
    await userEvent.click(screen.getByRole('button', { name: 'thích' }))
    expect(onResult).toHaveBeenCalledWith(false)
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
  })

  it('returns false without navigating while the session is loading', async () => {
    const { onResult, router } = setup('loading')
    await userEvent.click(screen.getByRole('button', { name: 'thích' }))
    expect(onResult).toHaveBeenCalledWith(false)
    expect(router.state.location.pathname).toBe('/posts/7')
  })
})
