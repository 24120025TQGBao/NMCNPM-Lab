import { afterEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { mapMatchDish } from '../api/adapters'
import { initialSessionState, loadSession, sessionReducer, STORAGE_KEY } from '../features/suggest/sessionReducer'
import { RequireAuth } from '../features/auth/RequireAuth'
import { RequireRole } from '../features/auth/RequireRole'
import { renderRoutes } from './renderWithAuth'

afterEach(() => sessionStorage.clear())

describe('QA09 adapters and session boundaries', () => {
  it('preserves weighted ratio separately from ingredient count and incomplete flag', () => {
    const dish = mapMatchDish({ id: 1, match_ratio: 0.8, have_count: 3, total_count: 5, is_incomplete: true, readiness: 'READY' })
    expect(dish.matchRatio).toBe(0.8)
    expect(dish.haveCount / dish.totalCount).toBe(0.6)
    expect(dish.isIncomplete).toBe(true)
  })
  it('recovers from corrupted session JSON', () => {
    sessionStorage.setItem(STORAGE_KEY, '{broken')
    expect(loadSession()).toEqual(initialSessionState)
  })
  it('restores pantry false rather than applying the default true', () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ match: { pantry: false } }))
    expect(loadSession().match.pantry).toBe(false)
  })
  it('reset removes previous recipe shopping selection and pins', () => {
    const state = { ...initialSessionState, match: { ...initialSessionState.match, pinnedIds: [5], shoppingDishIds: [33] } }
    expect(sessionReducer(state, { type: 'RESET_ALL' })).toEqual(initialSessionState)
  })
})

describe('QA09 route boundaries', () => {
  it('retains query parameters when a guest is redirected', async () => {
    const router = renderRoutes([
      { path: '/login', element: <p>Login boundary</p> },
      { element: <RequireAuth />, children: [{ path: '/posts/new', element: <p>Private content</p> }] },
    ], { authValue: { status: 'guest' }, initialEntry: '/posts/new?dish=33' })
    await screen.findByText('Login boundary')
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/posts/new?dish=33')
    expect(screen.queryByText('Private content')).not.toBeInTheDocument()
  })
  it('does not render admin content for a blocked admin', async () => {
    renderRoutes([
      { path: '/login', element: <p>Login boundary</p> },
      { element: <RequireRole role="ADMIN" />, children: [{ path: '/admin/reports', element: <p>Admin private content</p> }] },
    ], { authValue: { status: 'blocked', profile: { vai_tro: 'ADMIN' } }, initialEntry: '/admin/reports' })
    await screen.findByText('Login boundary')
    expect(screen.queryByText('Admin private content')).not.toBeInTheDocument()
  })
})

// BE18 now provides warning IDs in backend code; the real frontend warning UI is still absent.
// These TODOs must be replaced by RTL tests of the actual feature, never counted as PASS.
describe('QA09 allergy warning — waiting for the real frontend feature', () => {
  it.todo('unknown ingredient remains visible with a warning in both suggestion tabs')
  it.todo('filtered and unknown dishes never claim allergy safety')
  it.todo('guest temporary allergy selection survives navigation within the tab session')
})
