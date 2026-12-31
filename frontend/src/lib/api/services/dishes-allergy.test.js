import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('../client', () => ({ get: vi.fn() }))
const { get } = await import('../client')
const { dishes } = await import('./dishes')

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: [], meta: { page: 1, limit: 12, total: 0 } })
})

describe('catalog allergy request', () => {
  it('sends guest group IDs without authentication', async () => {
    await dishes.search({ search: 'phở', allergyGroupIds: [2, 5], authenticated: false })
    expect(get).toHaveBeenCalledWith('/dishes', expect.objectContaining({
      auth: false, query: expect.objectContaining({ allergy_group_ids: '2,5' }),
    }))
  })

  it('uses the member token and never sends guest group IDs', async () => {
    await dishes.search({ allergyGroupIds: [2, 5], authenticated: true })
    expect(get).toHaveBeenCalledWith('/dishes', expect.objectContaining({
      auth: true, query: expect.objectContaining({ allergy_group_ids: undefined }),
    }))
  })
})
