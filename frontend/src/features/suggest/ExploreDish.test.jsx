import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AllergyFilterContext, defaultAllergyFilter } from '../allergy/allergyFilterContext'
import { SuggestSessionProvider } from './SuggestSessionContext'
import SuggestTab from './components/SuggestTab'
import { get } from '../../lib/api/client'

vi.mock('../../lib/api/client', () => ({ get: vi.fn() }))

const member = { ...defaultAllergyFilter, authenticated: true, mode: 'profile', filterKey: 'profile:A' }
const first = { id: 12, name: 'Cháo gà', is_incomplete: false, unknown_allergy_ingredient_ids: [] }
const second = { id: 17, name: 'Gỏi cuốn', is_incomplete: true, unknown_allergy_ingredient_ids: [4] }
const exploreButton = () => screen.getByRole('button', { name: 'Khám phá món mới' })

async function start(filter = member) {
  const user = userEvent.setup()
  get.mockResolvedValueOnce({ data: [first] })
  render(
    <MemoryRouter>
      <SuggestSessionProvider>
        <AllergyFilterContext.Provider value={filter}>
          <SuggestTab />
        </AllergyFilterContext.Provider>
      </SuggestSessionProvider>
    </MemoryRouter>
  )
  await screen.findByRole('heading', { name: first.name })
  return user
}

describe('FE25 member exploration', () => {
  beforeEach(() => {
    sessionStorage.clear()
    get.mockReset()
  })

  it('does not offer member exploration to guests', async () => {
    await start(defaultAllergyFilter)
    expect(screen.queryByRole('button', { name: 'Khám phá món mới' })).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('keeps context, uses member auth, warns on uncertainty and shares session exclusions', async () => {
    const user = await start({ ...member, groupIds: [99] })
    get.mockResolvedValueOnce({ data: [first] })
    await user.click(screen.getByRole('button', { name: 'Trời mưa' }))
    await waitFor(() => expect(exploreButton()).toBeEnabled())
    get.mockResolvedValueOnce({ data: [second] })
    await user.click(exploreButton())
    await screen.findByRole('heading', { name: second.name })
    expect(get).toHaveBeenLastCalledWith('/suggestions/explore', expect.objectContaining({
      auth: true,
      query: expect.objectContaining({ exclude: '12', limit: 1, the: 'TROI_MUA', allergy_group_ids: undefined }),
    }))
    expect(screen.getByRole('note')).toBeInTheDocument()
    get.mockResolvedValueOnce({ data: [first] })
    await user.click(exploreButton())
    await screen.findByText(/Chưa có món mới phù hợp/)
    expect(get.mock.calls.at(-1)[1].query.exclude).toBe('12,17')
    expect(screen.getByRole('heading', { name: second.name })).toBeInTheDocument()
    get.mockResolvedValueOnce({ data: [] })
    await user.click(screen.getByRole('button', { name: 'Xem gợi ý khác' }))
    expect(get).toHaveBeenLastCalledWith('/suggestions', expect.objectContaining({
      query: expect.objectContaining({ exclude: '12,17' }),
    }))
  })

  it('points to the profile for missing preferences and keeps the current dish', async () => {
    const user = await start()
    get.mockRejectedValueOnce({ status: 400, code: 'VALIDATION_ERROR', message: 'Bạn cần lưu sở thích trước khi khám phá món mới' })
    await user.click(exploreButton())
    expect(await screen.findByRole('link', { name: 'Lưu sở thích' })).toHaveAttribute('href', '/me/profile')
    expect(screen.getByRole('heading', { name: first.name })).toBeInTheDocument()
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('keeps empty results separate from ordinary suggestions', async () => {
    const user = await start()
    get.mockResolvedValueOnce({ data: [] })
    await user.click(exploreButton())
    await screen.findByText(/Chưa có món mới phù hợp/)
    expect(get).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading', { name: first.name })).toBeInTheDocument()
  })

  it('retries exploration after reauthentication only once', async () => {
    const requestRelogin = vi.fn(retry => retry())
    const user = await start({ ...member, requestRelogin })
    get.mockRejectedValue({ status: 401 })
    await user.click(exploreButton())
    await screen.findByText(/Chưa tải được món mới/)
    expect(requestRelogin).toHaveBeenCalledTimes(1)
    expect(get.mock.calls.map(([path]) => path)).toEqual(['/suggestions', '/suggestions/explore', '/suggestions/explore'])
  })
})
