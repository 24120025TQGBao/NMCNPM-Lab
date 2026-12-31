import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../auth/AuthContext'
import { SuggestSessionProvider } from '../suggest/SuggestSessionContext'
import { STORAGE_KEY } from '../suggest/sessionReducer'
import { useDishSuggestions } from '../suggest/useDishSuggestions'
import { useIngredientMatch } from '../ingredient-match/useIngredientMatch'
import { vi as text } from '../../i18n/vi'
import { AllergyFilterProvider } from './AllergyFilterProvider'
import { AllergyFilterBar } from './AllergyFilterBar'
import { useAllergyFilter } from './useAllergyFilter'
import { getSuggestions } from '../../api/suggestionsApi'
import { matchDishes } from '../../api/dishMatchApi'
import DishSuggestionCard from '../suggest/components/DishSuggestionCard'
import SuggestPage from '../../pages/SuggestPage'
import MatchDishCard from '../ingredient-match/components/MatchDishCard'

vi.mock('../../api/suggestionsApi', () => ({ getSuggestions: vi.fn() }))
vi.mock('../../api/ingredientsApi', () => ({ searchIngredients: vi.fn(async () => []) }))
vi.mock('../../api/dishMatchApi', () => ({ matchDishes: vi.fn() }))
vi.mock('../../lib/api', async (orig) => ({ ...(await orig()), allergyGroups: { list: vi.fn() } }))
const { allergyGroups } = await import('../../lib/api')

const GROUPS = [
  { id: 2, slug: 'dau-phong', name: 'Đậu phộng' },
  { id: 5, slug: 'hai-san', name: 'Hải sản' },
]
let auth
const base = { allergyAssessed: true, unknownAllergyIngredientIds: [], isIncomplete: false }
const sugg = (id, extra = {}) => ({ id, name: `Món ${id}`, shortDescription: null, imageUrl: null, cookTimeMinutes: 5, flavor: null, tags: [], ...base, ...extra })
const matchDish = (id, extra = {}) => ({ id, name: `Món ${id}`, imageUrl: null, matchRatio: 1, haveCount: 1, totalCount: 1, missing: [], readiness: 'READY', ...base, ...extra })

function Wrapper({ children }) {
  return (
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <SuggestSessionProvider>
          <AllergyFilterProvider>{children}</AllergyFilterProvider>
        </SuggestSessionProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

function seedSession(session) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

beforeEach(() => {
  sessionStorage.clear()
  auth = { status: 'guest' }
  vi.clearAllMocks()
  getSuggestions.mockImplementation(async ({ exclude = [] }) => [sugg(exclude.length + 1)])
  matchDishes.mockResolvedValue([matchDish(1)])
  allergyGroups.list.mockResolvedValue(GROUPS)
})

const useAll = () => ({ filter: useAllergyFilter(), s: useDishSuggestions(), m: useIngredientMatch() })
const lastSuggestCall = () => getSuggestions.mock.calls.at(-1)[0]
const withIngredient = { ingredients: [{ id: 1, name: 'Tôm' }], pantry: true, results: null, queryKey: null, pinnedIds: [], shoppingDishIds: [] }

describe('guest selection', () => {
  it('suggestions: no selection sends no groups; choosing a group refetches with it and stores it in sessionStorage', async () => {
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.s.currentDish?.id).toBe(1))
    expect(lastSuggestCall()).toMatchObject({ allergyGroupIds: [], authenticated: false })

    act(() => result.current.filter.setGroupIds([5, 2]))
    await waitFor(() => expect(lastSuggestCall().allergyGroupIds).toEqual([2, 5]))
    expect(lastSuggestCall().authenticated).toBe(false)
    expect(JSON.parse(sessionStorage.getItem('hnag.guestAllergyGroups'))).toEqual([2, 5])
    // Kết quả của lần lọc cũ đã bị xóa, phiên mới bắt đầu với exclude rỗng.
    await waitFor(() => expect(result.current.s.history).toHaveLength(1))
    expect(lastSuggestCall().exclude).toEqual([])
  })

  it('restores the stored selection on a fresh mount and sends it', async () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2,5]')
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.s.currentDish).not.toBeNull())
    expect(result.current.filter.groupIds).toEqual([2, 5])
    expect(getSuggestions).toHaveBeenCalledTimes(1)
    expect(lastSuggestCall()).toMatchObject({ allergyGroupIds: [2, 5], authenticated: false })
  })

  it('match: the stored groups go with the request', async () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[5]')
    seedSession({ allergyKey: 'guest:5', suggest: { history: [sugg(1)], index: 0 }, match: withIngredient })
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await act(async () => { await result.current.m.findDishes() })
    expect(matchDishes).toHaveBeenCalledWith(expect.objectContaining({ ingredients: [1], allergyGroupIds: [5], authenticated: false }))
  })

  it('keeps working (no crash, selection kept for the page session) when sessionStorage is blocked', async () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.s.currentDish).not.toBeNull())
    act(() => result.current.filter.setGroupIds([2]))
    await waitFor(() => expect(lastSuggestCall().allergyGroupIds).toEqual([2]))
    expect(result.current.filter.groupIds).toEqual([2])
    getItem.mockRestore(); setItem.mockRestore()
  })
})

describe('stale results never show under another filter', () => {
  it('a stored session built for other groups is cleared before anything is shown', async () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2]')
    seedSession({ allergyKey: 'guest:5', suggest: { history: [sugg(99)], index: 0 }, match: { ...withIngredient, results: [matchDish(99)], queryKey: '1|true' } })
    const renders = []
    const { result } = renderHook(() => { const value = useAll(); renders.push(value); return value }, { wrapper: Wrapper })
    // Ngay lần render đầu, chưa đồng bộ: không hiện kết quả cũ.
    expect(renders[0].s.currentDish).toBeNull()
    expect(renders[0].m.results).toBeNull()
    expect(renders[0].filter.ready).toBe(false)
    await waitFor(() => expect(result.current.s.currentDish?.id).toBe(1))
    expect(result.current.m.results).toBeNull()
    expect(result.current.m.ingredients).toHaveLength(1) // lựa chọn nguyên liệu vẫn giữ
  })

  it('changing the groups drops the match results; the same groups keep them', async () => {
    seedSession({ allergyKey: 'guest:', suggest: { history: [sugg(1)], index: 0 }, match: { ...withIngredient, results: [matchDish(1)], queryKey: '1|true' } })
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.m.results).toHaveLength(1))
    act(() => result.current.filter.setGroupIds([]))
    expect(result.current.m.results).toHaveLength(1)
    act(() => result.current.filter.setGroupIds([5]))
    await waitFor(() => expect(result.current.m.results).toBeNull())
  })

  it('ignores a match response that arrives after the groups changed', async () => {
    seedSession({ allergyKey: 'guest:', suggest: { history: [sugg(1)], index: 0 }, match: withIngredient })
    let finish
    matchDishes.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.filter.ready).toBe(true))
    let pending
    act(() => { pending = result.current.m.findDishes() })
    act(() => result.current.filter.setGroupIds([2]))
    await act(async () => { finish([matchDish(7)]); await pending })
    await waitFor(() => expect(result.current.filter.ready).toBe(true))
    expect(result.current.m.results).toBeNull()
    expect(result.current.m.loading).toBe(false)
  })

  it('profileChanged() clears results (member edited the profile)', async () => {
    auth = { status: 'member' }
    seedSession({ allergyKey: 'profile:', suggest: { history: [sugg(1)], index: 0 }, match: { ...withIngredient, results: [matchDish(1)], queryKey: '1|true' } })
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.m.results).toHaveLength(1))
    act(() => result.current.filter.profileChanged())
    await waitFor(() => expect(result.current.m.results).toBeNull())
  })
})

describe('member', () => {
  it('sends only the Bearer (authenticated) and never the temporary guest choice', async () => {
    auth = { status: 'member' }
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2,5]')
    seedSession({ allergyKey: 'profile:', suggest: {}, match: withIngredient })
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.s.currentDish).not.toBeNull())
    expect(lastSuggestCall()).toMatchObject({ allergyGroupIds: [], authenticated: true })
    expect(result.current.filter.mode).toBe('profile')
    // Lựa chọn tạm của khách vẫn nằm trong sessionStorage để dùng lại sau khi đăng xuất, nhưng không được gửi.
    expect(sessionStorage.getItem('hnag.guestAllergyGroups')).toBe('[2,5]')
    await act(async () => { await result.current.m.findDishes() })
    expect(matchDishes).toHaveBeenCalledWith(expect.objectContaining({ allergyGroupIds: [], authenticated: true }))
  })

  it('makes no request until the session is restored (never filters a member as a guest)', async () => {
    auth = { status: 'loading' }
    const { result, rerender } = renderHook(useAll, { wrapper: Wrapper })
    await new Promise((r) => setTimeout(r, 30))
    expect(getSuggestions).not.toHaveBeenCalled()
    expect(result.current.s.loading).toBe(true)
    auth = { status: 'member' }
    rerender()
    await waitFor(() => expect(getSuggestions).toHaveBeenCalledTimes(1))
    expect(lastSuggestCall().authenticated).toBe(true)
  })

  it('findDishes waits while the filter is not ready', async () => {
    auth = { status: 'loading' }
    seedSession({ allergyKey: null, suggest: {}, match: withIngredient })
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    let outcome
    await act(async () => { outcome = await result.current.m.findDishes() })
    expect(outcome).toMatchObject({ success: false, reason: 'ALLERGY_FILTER_LOADING' })
    expect(matchDishes).not.toHaveBeenCalled()
  })

  it('logging in or out changes the filter and clears the previous results', async () => {
    seedSession({ allergyKey: 'guest:', suggest: { history: [sugg(1)], index: 0 }, match: { ...withIngredient, results: [matchDish(1)], queryKey: '1|true' } })
    const { result, rerender } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.m.results).toHaveLength(1))
    auth = { status: 'member' }
    rerender()
    await waitFor(() => expect(result.current.m.results).toBeNull())
  })

  it('logging in as a different account clears results built for the previous profile', async () => {
    auth = { status: 'member', session: { user: { id: 'u1' } } }
    seedSession({ allergyKey: 'profile:u1', suggest: { history: [sugg(1)], index: 0 }, match: { ...withIngredient, results: [matchDish(1)], queryKey: '1|true' } })
    const { result, rerender } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.m.results).toHaveLength(1))
    auth = { status: 'member', session: { user: { id: 'u2' } } }
    rerender()
    await waitFor(() => expect(result.current.m.results).toBeNull())
  })

  it('a blocked account is treated as a guest (no Bearer)', async () => {
    auth = { status: 'blocked' }
    const { result } = renderHook(useAll, { wrapper: Wrapper })
    await waitFor(() => expect(result.current.s.currentDish).not.toBeNull())
    expect(lastSuggestCall().authenticated).toBe(false)
  })
})

describe('SuggestPage', () => {
  it('shows the allergy bar above both tabs, and the first suggestion is requested with the stored groups', async () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2]')
    render(<Wrapper><SuggestPage /></Wrapper>)
    expect(await screen.findByRole('region', { name: text.allergyFilter.barTitle })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(getSuggestions).toHaveBeenCalledTimes(1))
    expect(lastSuggestCall().allergyGroupIds).toEqual([2])
    expect(await screen.findByText(text.allergyFilter.notFound)).toBeInTheDocument()
  })
})

describe('AllergyFilterBar', () => {
  const renderBar = () => render(<Wrapper><AllergyFilterBar /></Wrapper>)

  it('guest: shows the groups, toggles them and can clear all', async () => {
    const user = userEvent.setup()
    renderBar()
    const chip = await screen.findByRole('button', { name: 'Đậu phộng' })
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    await user.click(chip)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'true'))
    await user.click(screen.getByRole('button', { name: text.allergyFilter.clear }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'false'))
    expect(sessionStorage.getItem('hnag.guestAllergyGroups')).toBeNull()
  })

  it('guest: shows loading, then an error with a working retry', async () => {
    const user = userEvent.setup()
    allergyGroups.list.mockRejectedValueOnce(new Error('x'))
    renderBar()
    expect(screen.getByText(text.allergyFilter.groupsLoading)).toBeInTheDocument()
    expect(await screen.findByText(text.allergyFilter.groupsFailed)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: text.allergyFilter.retry }))
    expect(await screen.findByRole('button', { name: 'Hải sản' })).toBeInTheDocument()
    expect(allergyGroups.list).toHaveBeenCalledTimes(2)
  })

  it('guest: a stored group the list cannot name still shows as a selected chip', async () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[9]')
    allergyGroups.list.mockRejectedValue(new Error('x'))
    renderBar()
    expect(await screen.findByRole('button', { name: 'Nhóm #9' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('member: shows "Đang lọc theo hồ sơ của bạn" with a link to /me/profile and no group chips or group request', async () => {
    auth = { status: 'member' }
    renderBar()
    expect(await screen.findByText(text.allergyFilter.profileActive)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: text.allergyFilter.profileLink })).toHaveAttribute('href', '/me/profile')
    expect(screen.queryByRole('button', { name: 'Đậu phộng' })).not.toBeInTheDocument()
    expect(allergyGroups.list).not.toHaveBeenCalled()
  })

  it('renders nothing without the provider', () => {
    const { container } = render(<MemoryRouter><AllergyFilterBar /></MemoryRouter>)
    expect(container).toBeEmptyDOMElement()
  })
})

// PO03 mục 3
describe('card warnings and wording', () => {
  const UNKNOWN = text.allergyFilter.unknown
  const NOT_FOUND = text.allergyFilter.notFound
  const renderCards = (dishOverrides, matchOverrides = dishOverrides) => render(
    <Wrapper>
      <DishSuggestionCard dish={sugg(1, dishOverrides)} isSkipped={false} onCook={() => {}} />
      <MatchDishCard dish={matchDish(2, matchOverrides)} />
    </Wrapper>,
  )

  it('a dish with unknown ingredients still shows, with the "chưa xác định" warning, on both card types', () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2]')
    renderCards({ unknownAllergyIngredientIds: [211] })
    expect(screen.getByText('Món 1')).toBeInTheDocument()
    expect(screen.getByText('Món 2')).toBeInTheDocument()
    expect(screen.getAllByText(UNKNOWN)).toHaveLength(2)
    expect(screen.queryByText(NOT_FOUND)).not.toBeInTheDocument()
  })

  it('shows the ingredient name when the API provides one', () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2]')
    renderCards({ unknownAllergyIngredientIds: [211], unknownAllergyIngredients: [{ id: 211, name: 'Đậu phộng' }] })
    expect(screen.getAllByText(/Đậu phộng/)).toHaveLength(2)
  })

  it('guest with groups and an assessed dish without unknowns: "Không thấy nguyên liệu bạn đã chọn"', () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2]')
    renderCards({})
    expect(screen.getAllByText(NOT_FOUND)).toHaveLength(2)
    expect(screen.queryByText(UNKNOWN)).not.toBeInTheDocument()
  })

  it('an incomplete dish, or one the backend did not assess, never gets the reassuring line', () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', '[2]')
    renderCards({ isIncomplete: true })
    expect(screen.queryByText(NOT_FOUND)).not.toBeInTheDocument()
    expect(screen.getAllByText(UNKNOWN)).toHaveLength(2)
    cleanup()
    renderCards({ allergyAssessed: false })
    expect(screen.queryByText(NOT_FOUND)).not.toBeInTheDocument()
    expect(screen.getAllByText(UNKNOWN)).toHaveLength(2)
  })

  it('no filter selected: no allergy line at all', () => {
    const { container } = renderCards({})
    expect(screen.queryByText(NOT_FOUND)).not.toBeInTheDocument()
    expect(screen.queryByText(UNKNOWN)).not.toBeInTheDocument()
    expect(container.querySelectorAll('[role="note"]')).toHaveLength(0)
  })

  it('member: warns about unknown ingredients but never claims "Không thấy…"', () => {
    auth = { status: 'member' }
    renderCards({ unknownAllergyIngredientIds: [211] }, {})
    expect(screen.getAllByText(UNKNOWN)).toHaveLength(1)
    expect(screen.queryByText(NOT_FOUND)).not.toBeInTheDocument()
  })

  it('the words "an toàn" appear nowhere: not in any rendered state, not in the allergy strings', () => {
    const states = [
      [{}, 'guest'], [{ unknownAllergyIngredientIds: [211] }, 'guest'], [{ isIncomplete: true }, 'guest'],
      [{ allergyAssessed: false }, 'guest'], [{}, 'none'], [{ unknownAllergyIngredientIds: [211] }, 'member'],
    ]
    for (const [overrides, who] of states) {
      sessionStorage.clear()
      auth = { status: who === 'member' ? 'member' : 'guest' }
      if (who === 'guest') sessionStorage.setItem('hnag.guestAllergyGroups', '[2]')
      const { container } = renderCards(overrides)
      expect(container.textContent).not.toMatch(/an toàn/i)
      expect(container.textContent).not.toMatch(/\bsafe\b/i)
      cleanup()
    }
    const { container } = renderBar()
    expect(container.textContent).not.toMatch(/an toàn/i)
    expect(JSON.stringify(text.allergyFilter, (_k, v) => (typeof v === 'function' ? v(1) : v))).not.toMatch(/an toàn/i)
  })

  function renderBar() { return render(<Wrapper><AllergyFilterBar /></Wrapper>) }
})
