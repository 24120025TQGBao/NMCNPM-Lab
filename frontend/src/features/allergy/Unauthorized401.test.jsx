import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { parseApiError } from '../../lib/api/errors'
import { AuthContext } from '../auth/AuthContext'
import { SuggestSessionProvider } from '../suggest/SuggestSessionContext'
import { STORAGE_KEY } from '../suggest/sessionReducer'
import SuggestTab from '../suggest/components/SuggestTab'
import { useIngredientMatch } from '../ingredient-match/useIngredientMatch'
import { vi as text } from '../../i18n/vi'
import { AllergyFilterProvider } from './AllergyFilterProvider'
import { getSuggestions } from '../../api/suggestionsApi'
import { matchDishes } from '../../api/dishMatchApi'

vi.mock('../../api/suggestionsApi', () => ({ getSuggestions: vi.fn() }))
vi.mock('../../api/dishMatchApi', () => ({ matchDishes: vi.fn() }))

const unauthorized = () => parseApiError(401, { error: { code: 'UNAUTHORIZED', message: '' } })
const dish = (id) => ({ id, name: `Món ${id}`, shortDescription: null, imageUrl: null, cookTimeMinutes: 5, flavor: null, tags: [], allergyAssessed: true, unknownAllergyIngredientIds: [], isIncomplete: false })
const matchDish = (id) => ({ ...dish(id), matchRatio: 1, haveCount: 1, totalCount: 1, missing: [], readiness: 'READY' })
let auth

function Wrapper({ children }) {
  return (
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <SuggestSessionProvider><AllergyFilterProvider>{children}</AllergyFilterProvider></SuggestSessionProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 40)) })
const dialog = () => screen.queryByRole('dialog', { name: text.relogin.title })
async function login(user) {
  const box = within(screen.getByRole('dialog'))
  await user.type(box.getByLabelText(text.auth.email), 'a@b.co')
  await user.type(box.getByLabelText(text.auth.password), 'secret123')
  await user.click(box.getByRole('button', { name: text.relogin.submit }))
}

beforeEach(() => {
  sessionStorage.clear()
  vi.clearAllMocks()
  auth = { status: 'member', session: { user: { id: 'u1' } }, signIn: vi.fn().mockResolvedValue(undefined) }
})

describe('suggestions tab: 401 uses the existing ReloginDialog', () => {
  it('opens the dialog once, does not retry on its own, and keeps a manual retry', async () => {
    const user = userEvent.setup()
    getSuggestions.mockRejectedValue(unauthorized())
    render(<Wrapper><SuggestTab /></Wrapper>)
    expect(await screen.findByRole('dialog', { name: text.relogin.title })).toBeInTheDocument()
    await settle()
    expect(getSuggestions).toHaveBeenCalledTimes(1) // không lặp với token hỏng
    await user.click(screen.getByRole('button', { name: text.relogin.cancel }))
    expect(dialog()).not.toBeInTheDocument()
    await settle()
    expect(getSuggestions).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeInTheDocument()
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('after a successful login it retries exactly once and shows the dish', async () => {
    const user = userEvent.setup()
    getSuggestions.mockRejectedValueOnce(unauthorized()).mockResolvedValue([dish(7)])
    render(<Wrapper><SuggestTab /></Wrapper>)
    await screen.findByRole('dialog', { name: text.relogin.title })
    await login(user)
    expect(await screen.findByText('Món 7')).toBeInTheDocument()
    expect(auth.signIn).toHaveBeenCalledWith({ email: 'a@b.co', password: 'secret123' })
    expect(getSuggestions).toHaveBeenCalledTimes(2)
    expect(dialog()).not.toBeInTheDocument()
  })

  it('if the retry after login is still 401: shows the error, no second dialog, no more automatic calls', async () => {
    const user = userEvent.setup()
    getSuggestions.mockRejectedValue(unauthorized())
    render(<Wrapper><SuggestTab /></Wrapper>)
    await screen.findByRole('dialog', { name: text.relogin.title })
    await login(user)
    await waitFor(() => expect(getSuggestions).toHaveBeenCalledTimes(2))
    await settle()
    expect(dialog()).not.toBeInTheDocument()
    expect(getSuggestions).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeInTheDocument()
  })

  it('other errors (500) do not open the dialog', async () => {
    getSuggestions.mockRejectedValue(parseApiError(500, null))
    render(<Wrapper><SuggestTab /></Wrapper>)
    await screen.findByRole('alert')
    expect(dialog()).not.toBeInTheDocument()
  })

  it('a guest never gets the dialog (no Bearer was sent)', async () => {
    auth = { status: 'guest', signIn: vi.fn() }
    getSuggestions.mockRejectedValue(unauthorized())
    render(<Wrapper><SuggestTab /></Wrapper>)
    await screen.findByRole('alert')
    expect(dialog()).not.toBeInTheDocument()
  })
})

function MatchHarness() {
  const { findDishes, results, error, loading } = useIngredientMatch()
  return (
    <div>
      <button onClick={() => findDishes()}>tìm</button>
      {loading && <p>đang tìm</p>}
      {error && <p role="alert">{error}</p>}
      {results && <ul>{results.map((d) => <li key={d.id}>{d.name}</li>)}</ul>}
    </div>
  )
}

describe('ingredient match tab: 401', () => {
  const seed = () => sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
    allergyKey: 'profile:u1', suggest: {},
    match: { ingredients: [{ id: 1, name: 'Tôm' }], pantry: true, results: null, queryKey: null },
  }))

  it('opens the dialog, and after login retries once and shows results', async () => {
    const user = userEvent.setup()
    seed()
    matchDishes.mockRejectedValueOnce(unauthorized()).mockResolvedValue([matchDish(3)])
    render(<Wrapper><MatchHarness /></Wrapper>)
    await user.click(screen.getByRole('button', { name: 'tìm' }))
    await screen.findByRole('dialog', { name: text.relogin.title })
    expect(matchDishes).toHaveBeenCalledTimes(1)
    await login(user)
    expect(await screen.findByText('Món 3')).toBeInTheDocument()
    expect(matchDishes).toHaveBeenCalledTimes(2)
    expect(matchDishes).toHaveBeenLastCalledWith(expect.objectContaining({ authenticated: true }))
  })

  it('cancel keeps the error and makes no further call; a still-401 retry does not reopen the dialog', async () => {
    const user = userEvent.setup()
    seed()
    matchDishes.mockRejectedValue(unauthorized())
    render(<Wrapper><MatchHarness /></Wrapper>)
    await user.click(screen.getByRole('button', { name: 'tìm' }))
    await screen.findByRole('dialog', { name: text.relogin.title })
    await user.click(screen.getByRole('button', { name: text.relogin.cancel }))
    await settle()
    expect(matchDishes).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'tìm' }))
    await screen.findByRole('dialog', { name: text.relogin.title })
    await login(user)
    await waitFor(() => expect(matchDishes).toHaveBeenCalledTimes(3))
    await settle()
    expect(dialog()).not.toBeInTheDocument()
    expect(matchDishes).toHaveBeenCalledTimes(3)
  })
})
