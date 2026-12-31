import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import SearchPage from './SearchPage'
import { AllergyFilterContext } from '../features/allergy/allergyFilterContext'

vi.mock('../lib/api', async (original) => ({
  ...(await original()),
  dishes: { search: vi.fn(), categories: vi.fn() },
  allergyGroups: { list: vi.fn() },
}))
const { dishes, allergyGroups } = await import('../lib/api')

beforeEach(() => {
  vi.clearAllMocks()
  dishes.categories.mockResolvedValue([])
  allergyGroups.list.mockResolvedValue([{ id: 2, name: 'Đậu phộng' }])
  dishes.search.mockResolvedValue({ data: [{ id: 1, name: 'Món A', allergyAssessed: true,
    isIncomplete: false, unknownAllergyIngredientIds: [211],
    unknownAllergyIngredients: [{ id: 211, name: 'Bơ đậu phộng' }] }],
  meta: { page: 1, limit: 12, total: 1 } })
})

function open(filter) {
  const router = createMemoryRouter([{ path: '/search', element: <SearchPage /> }], { initialEntries: ['/search'] })
  render(<AllergyFilterContext.Provider value={{ provided: true, ready: true, mode: filter.authenticated ? 'profile' : 'guest',
    filterKey: filter.authenticated ? 'profile:user' : 'guest:2', groupIds: filter.authenticated ? [] : [2],
    setGroupIds: vi.fn(), ...filter }}><RouterProvider router={router} /></AllergyFilterContext.Provider>)
}

describe('search page allergy filtering', () => {
  it('uses guest groups and shows the unknown ingredient name', async () => {
    open({ authenticated: false })
    expect(await screen.findByText('Tìm thấy 1 món ăn')).toBeInTheDocument()
    expect(dishes.search).toHaveBeenCalledWith(expect.objectContaining({ allergyGroupIds: [2], authenticated: false }))
    expect(screen.getByText(/Bơ đậu phộng/)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('uses the member profile, without guest group IDs', async () => {
    open({ authenticated: true })
    await waitFor(() => expect(dishes.search).toHaveBeenCalledWith(expect.objectContaining({ allergyGroupIds: [], authenticated: true })))
    expect(screen.getByText(/Bơ đậu phộng/)).toBeInTheDocument()
  })
})
