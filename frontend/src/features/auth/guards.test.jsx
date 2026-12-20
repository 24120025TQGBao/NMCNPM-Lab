import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { RequireAuth } from './RequireAuth'
import { RequireRole } from './RequireRole'
import { AuthForm } from './AuthForm'
import { renderRoutes } from '../../test/renderWithAuth'
import { useLocation } from 'react-router-dom'

const login = { path: '/login', element: <p>trang đăng nhập</p> }

function authRoutes() {
  return [login, { element: <RequireAuth />, children: [{ path: '/posts/new', element: <p>form đăng bài</p> }] }]
}
function adminRoutes() {
  return [login, { element: <RequireRole role="ADMIN" />, children: [{ path: '/admin/reports', element: <p>kiểm duyệt</p> }] }]
}

describe('RequireAuth', () => {
  it('redirects guest to login with redirectTo', async () => {
    const router = renderRoutes(authRoutes(), { authValue: { status: 'guest' }, initialEntry: '/posts/new' })
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?redirectTo=%2Fposts%2Fnew')
  })
  it('redirects blocked user to login', async () => {
    renderRoutes(authRoutes(), { authValue: { status: 'blocked' }, initialEntry: '/posts/new' })
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
  })
  it('shows spinner while loading', () => {
    renderRoutes(authRoutes(), { authValue: { status: 'loading' }, initialEntry: '/posts/new' })
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.queryByText('trang đăng nhập')).not.toBeInTheDocument()
  })
  it('renders page for member', () => {
    renderRoutes(authRoutes(), { authValue: { status: 'member' }, initialEntry: '/posts/new' })
    expect(screen.getByText('form đăng bài')).toBeInTheDocument()
  })
})

describe('RequireRole', () => {
  it('blocks regular member', () => {
    renderRoutes(adminRoutes(), { authValue: { status: 'member', profile: { vai_tro: 'USER' } }, initialEntry: '/admin/reports' })
    expect(screen.queryByText('kiểm duyệt')).not.toBeInTheDocument()
    expect(screen.getByText('Bạn không có quyền truy cập')).toBeInTheDocument()
  })
  it('blocks member without profile', () => {
    renderRoutes(adminRoutes(), { authValue: { status: 'member', profile: null }, initialEntry: '/admin/reports' })
    expect(screen.queryByText('kiểm duyệt')).not.toBeInTheDocument()
  })
  it('allows admin', () => {
    renderRoutes(adminRoutes(), { authValue: { status: 'member', profile: { vai_tro: 'ADMIN' } }, initialEntry: '/admin/reports' })
    expect(screen.getByText('kiểm duyệt')).toBeInTheDocument()
  })
  it('sends guest to login', async () => {
    renderRoutes(adminRoutes(), { authValue: { status: 'guest' }, initialEntry: '/admin/reports' })
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
  })
})

describe('redirectTo with query string', () => {
  const target = '/posts/new?dish=3&tab=a%20b'

  function Where() {
    const { pathname, search } = useLocation()
    return <p>{`đang ở ${pathname}${search}`}</p>
  }

  it('RequireAuth keeps the whole path and query in redirectTo', async () => {
    const router = renderRoutes(
      [login, { element: <RequireAuth />, children: [{ path: '/posts/new', element: <p>form đăng bài</p> }] }],
      { authValue: { status: 'guest' }, initialEntry: target },
    )
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe(target)
  })

  it('RequireRole keeps the whole path and query in redirectTo', async () => {
    const router = renderRoutes(adminRoutes(), {
      authValue: { status: 'guest' },
      initialEntry: '/admin/reports?status=PENDING&page=2',
    })
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/admin/reports?status=PENDING&page=2')
  })

  it('after login, the member returns to the exact page with its query', async () => {
    renderRoutes(
      [
        { path: '/login', element: <AuthForm mode="login" /> },
        { path: '/posts/new', element: <Where /> },
      ],
      { authValue: { configured: true, status: 'member', session: {} }, initialEntry: `/login?redirectTo=${encodeURIComponent(target)}` },
    )
    expect(await screen.findByText(`đang ở ${target}`)).toBeInTheDocument()
  })
})

describe('external redirectTo is blocked after login', () => {
  function Home() {
    const { pathname, search } = useLocation()
    return <p>{`về ${pathname}${search}`}</p>
  }

  it.each([
    ['absolute URL', 'https://evil.example/phish'],
    ['protocol-relative URL', '//evil.example/phish'],
    ['backslash trick', '/\\evil.example'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['relative path without slash', 'posts/new'],
  ])('falls back to home for %s', async (_name, value) => {
    renderRoutes(
      [
        { path: '/login', element: <AuthForm mode="login" /> },
        { path: '/', element: <Home /> },
      ],
      { authValue: { configured: true, status: 'member', session: {} }, initialEntry: `/login?redirectTo=${encodeURIComponent(value)}` },
    )
    expect(await screen.findByText('về /')).toBeInTheDocument()
  })
})
