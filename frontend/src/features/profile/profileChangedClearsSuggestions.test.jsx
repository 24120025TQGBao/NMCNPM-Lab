import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AllergyFilterContext, defaultAllergyFilter } from '../allergy/allergyFilterContext'
import { renderRoutes } from '../../test/renderWithAuth'
import ProfilePage from './ProfilePage'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  me: { getProfile: vi.fn(), updateProfile: vi.fn(), getAllergies: vi.fn(), updateAllergies: vi.fn() },
  allergyGroups: { list: vi.fn() },
  ingredients: { search: vi.fn() },
}))
const { me, allergyGroups } = await import('../../lib/api')

// FE14: sau khi lưu hồ sơ dị ứng, kết quả gợi ý đã lọc theo hồ sơ cũ phải bị xóa.
describe('saving the allergy profile', () => {
  it('tells the suggestion filter that the profile changed, only after a successful save', async () => {
    const user = userEvent.setup()
    const profileChanged = vi.fn()
    me.getProfile.mockResolvedValue({ displayName: 'Minh', avatarUrl: null, dietaryNotes: null })
    me.getAllergies.mockResolvedValue({ allergyGroupIds: [], ingredientRestrictions: [] })
    allergyGroups.list.mockResolvedValue([{ id: 1, slug: 'hai-san', name: 'Hải sản' }])
    me.updateAllergies.mockRejectedValueOnce(Object.assign(new Error('Lỗi'), { status: 500 }))
    me.updateAllergies.mockResolvedValueOnce({ allergyGroupIds: [1], ingredientRestrictions: [] })

    renderRoutes(
      [{ path: '/me/profile', element: <AllergyFilterContext.Provider value={{ ...defaultAllergyFilter, provided: true, profileChanged }}><ProfilePage /></AllergyFilterContext.Provider> }],
      { authValue: { status: 'member', isAuthenticated: true, refreshProfile: vi.fn() }, initialEntry: '/me/profile' },
    )
    const section = await screen.findByRole('region', { name: 'Dị ứng và kiêng kỵ' })
    await user.click(await within(section).findByRole('button', { name: 'Hải sản' }))
    const save = within(section).getByRole('button', { name: /Lưu/ })
    await user.click(save)
    await waitFor(() => expect(me.updateAllergies).toHaveBeenCalledTimes(1))
    expect(profileChanged).not.toHaveBeenCalled()
    await user.click(within(section).getByRole('button', { name: /Lưu/ }))
    await waitFor(() => expect(profileChanged).toHaveBeenCalledTimes(1))
  })
})
