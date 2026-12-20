import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../client', () => ({ get: vi.fn(), put: vi.fn() }))
const { get, put } = await import('../client')
const { me } = await import('./me')

beforeEach(() => { get.mockReset(); put.mockReset() })

describe('me service (profile and allergies)', () => {
  it('PUT /me/profile sends all three fields, with auth and no user_id', async () => {
    put.mockResolvedValue({ data: { display_name: 'Minh', avatar_url: null, dietary_notes: null } })
    const result = await me.updateProfile({ displayName: ' Minh ', avatarUrl: '', dietaryNotes: '', userId: 'x' })
    expect(put).toHaveBeenCalledWith('/me/profile', { display_name: 'Minh', avatar_url: null, dietary_notes: null }, expect.objectContaining({ auth: true, mockable: true }))
    expect(result).toEqual({ displayName: 'Minh', avatarUrl: null, dietaryNotes: null })
  })

  it('PUT /me/allergies sends both arrays, using [] for empty lists, with auth and no user_id', async () => {
    put.mockResolvedValue({ data: { allergy_group_ids: [], ingredient_restrictions: [] } })
    await me.updateAllergies({ allergyGroupIds: [], ingredientRestrictions: [], user_id: 'x' })
    expect(put).toHaveBeenCalledWith('/me/allergies', { allergy_group_ids: [], ingredient_restrictions: [] }, expect.objectContaining({ auth: true, mockable: true }))
    put.mockResolvedValue({ data: { allergy_group_ids: [2], ingredient_restrictions: [{ ingredient_id: 100, type: 'AVOID' }] } })
    const result = await me.updateAllergies({ allergyGroupIds: [2], ingredientRestrictions: [{ ingredientId: 100, type: 'AVOID' }] })
    expect(put).toHaveBeenLastCalledWith('/me/allergies', { allergy_group_ids: [2], ingredient_restrictions: [{ ingredient_id: 100, type: 'AVOID' }] }, expect.any(Object))
    expect(result).toEqual({ allergyGroupIds: [2], ingredientRestrictions: [{ ingredientId: 100, type: 'AVOID', name: null }] })
  })

  it('GET calls map snake_case to camelCase and require auth', async () => {
    get.mockResolvedValueOnce({ data: { display_name: 'A', avatar_url: 'https://x.test/a.png', dietary_notes: 'n' } })
    expect(await me.getProfile()).toEqual({ displayName: 'A', avatarUrl: 'https://x.test/a.png', dietaryNotes: 'n' })
    expect(get).toHaveBeenLastCalledWith('/me/profile', expect.objectContaining({ auth: true }))
    get.mockResolvedValueOnce({ data: { allergy_group_ids: [1], ingredient_restrictions: [] } })
    expect(await me.getAllergies()).toEqual({ allergyGroupIds: [1], ingredientRestrictions: [] })
    expect(get).toHaveBeenLastCalledWith('/me/allergies', expect.objectContaining({ auth: true }))
  })

  it('get() still calls the real /me endpoint that useAuth depends on (not mockable)', async () => {
    get.mockResolvedValue({ ten_hien_thi: 'A', vai_tro: 'USER' })
    expect(await me.get()).toEqual({ ten_hien_thi: 'A', vai_tro: 'USER' })
    expect(get).toHaveBeenCalledWith('/me', { auth: true, signal: undefined })
  })

  it('GET and PUT /me/preferences map attribute lists with auth and omit user_id', async () => {
    get.mockResolvedValueOnce({
      data: {
        attribute_ids: [1, 4],
        attributes: [
          { id: 1, group: 'CATEGORY', name: 'Món nước' },
          { id: 4, group: 'FLAVOR', name: 'Cay' },
        ],
      },
    })
    expect(await me.getPreferences()).toEqual({
      attributeIds: [1, 4],
      attributes: [
        { id: 1, group: 'CATEGORY', name: 'Món nước' },
        { id: 4, group: 'FLAVOR', name: 'Cay' },
      ],
    })
    expect(get).toHaveBeenLastCalledWith('/me/preferences', expect.objectContaining({ auth: true, mockable: true }))

    put.mockResolvedValueOnce({ data: { attribute_ids: [1], attributes: [{ id: 1, group: 'CATEGORY', name: 'Món nước' }] } })
    const saved = await me.updatePreferences({ attributeIds: [1], user_id: 'other' })
    expect(put).toHaveBeenLastCalledWith('/me/preferences', { attribute_ids: [1] }, expect.objectContaining({ auth: true, mockable: true }))
    expect(saved).toEqual({
      attributeIds: [1],
      attributes: [{ id: 1, group: 'CATEGORY', name: 'Món nước' }],
    })
  })
})
