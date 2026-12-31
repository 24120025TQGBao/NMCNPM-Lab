import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { mapMatchDish, mapSuggestionDish } from '../api/adapters'
import { AuthContext } from '../features/auth/AuthContext'
import { SuggestSessionProvider } from '../features/suggest/SuggestSessionContext'
import { AllergyFilterProvider } from '../features/allergy/AllergyFilterProvider'
import { AllergyFilterBar } from '../features/allergy/AllergyFilterBar'
import { GUEST_ALLERGY_STORAGE_KEY } from '../features/allergy/guestAllergyStorage'
import DishSuggestionCard from '../features/suggest/components/DishSuggestionCard'
import MatchDishCard from '../features/ingredient-match/components/MatchDishCard'
import { vi as text } from '../i18n/vi'
import { initialSessionState, loadSession, sessionReducer, STORAGE_KEY } from '../features/suggest/sessionReducer'
import { RequireAuth } from '../features/auth/RequireAuth'
import { RequireRole } from '../features/auth/RequireRole'
import { renderRoutes } from './renderWithAuth'

afterEach(() => sessionStorage.clear())

vi.mock('../lib/api', async (original) => ({
  ...(await original()),
  allergyGroups: { list: vi.fn(async () => [{ id: 2, slug: 'dau-phong', name: 'Đậu phộng' }]) },
}))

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

function AllergyWrapper({ children }) {
  return (
    <MemoryRouter initialEntries={['/goi-y']}>
      <AuthContext.Provider value={{ status: 'guest', isAuthenticated: false }}>
        <SuggestSessionProvider><AllergyFilterProvider>{children}</AllergyFilterProvider></SuggestSessionProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

const rawDish = (id, extra = {}) => ({ id, name: `QA dish ${id}`, match_ratio: 0.8, have_count: 1, total_count: 2, readiness: 'MISSING_1_2', missing: [], is_incomplete: false, unknown_allergy_ingredient_ids: [], ...extra })
const cards = (extra) => <AllergyWrapper>
  <DishSuggestionCard dish={mapSuggestionDish(rawDish(1, extra))} isSkipped={false} />
  <MatchDishCard dish={mapMatchDish(rawDish(2, extra))} />
</AllergyWrapper>

function LocationMarker() {
  return <p data-testid="qa09-location">{useLocation().search}</p>
}

describe('QA09 allergy warning on the real FE14 feature', () => {
  it('keeps unknown dishes visible with warnings after mapping the API DTO on both card types', () => {
    sessionStorage.setItem(GUEST_ALLERGY_STORAGE_KEY, '[2]')
    render(cards({ unknown_allergy_ingredient_ids: [211] }))
    expect(screen.getByText('QA dish 1')).toBeInTheDocument()
    expect(screen.getByText('QA dish 2')).toBeInTheDocument()
    expect(screen.getAllByText(text.allergyFilter.unknown)).toHaveLength(2)
    expect(screen.queryByText(text.allergyFilter.notFound)).not.toBeInTheDocument()
  })

  it('does not promise safety and avoids the reassuring line for unknown, incomplete or unassessed dishes', () => {
    sessionStorage.setItem(GUEST_ALLERGY_STORAGE_KEY, '[2]')
    const { rerender, container } = render(cards({}))
    expect(screen.getAllByText(text.allergyFilter.notFound)).toHaveLength(2)
    expect(container.textContent).not.toMatch(/an toàn|allergy.free|safe to eat/i)
    for (const extra of [
      { unknown_allergy_ingredient_ids: [211] },
      { is_incomplete: true },
      { unknown_allergy_ingredient_ids: undefined, is_incomplete: undefined },
    ]) {
      rerender(cards(extra))
      expect(screen.getAllByText(text.allergyFilter.unknown)).toHaveLength(2)
      expect(screen.queryByText(text.allergyFilter.notFound)).not.toBeInTheDocument()
      expect(container.textContent).not.toMatch(/an toàn|allergy.free|safe to eat/i)
    }
  })

  it('restores the real guest filter after navigation and provider remount within the tab session', async () => {
    const user = userEvent.setup()
    const screenWithBar = <AllergyWrapper><AllergyFilterBar /><Link to="/goi-y?tab=nguyen-lieu">QA navigate</Link><LocationMarker /></AllergyWrapper>
    const first = render(screenWithBar)
    await user.click(await screen.findByRole('button', { name: 'Đậu phộng' }))
    expect(JSON.parse(sessionStorage.getItem(GUEST_ALLERGY_STORAGE_KEY))).toEqual([2])
    await user.click(screen.getByRole('link', { name: 'QA navigate' }))
    expect(screen.getByTestId('qa09-location')).toHaveTextContent('tab=nguyen-lieu')
    expect(screen.getByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'true')
    first.unmount()
    render(screenWithBar)
    expect(await screen.findByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'true')
  })
})
