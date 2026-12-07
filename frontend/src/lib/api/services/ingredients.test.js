import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../client', () => ({ get: vi.fn() }))
const { get } = await import('../client')
const { ingredients } = await import('./ingredients')

beforeEach(() => get.mockReset())

describe('ingredients service', () => {
  it('calls GET /ingredients with search and limit, mockable and without auth', async () => {
    get.mockResolvedValue({ data: [{ id: 5, name: 'Cà chua', is_basic_pantry: false }] })
    const signal = new AbortController().signal
    const result = await ingredients.search('cà', { limit: 8, signal })
    expect(get).toHaveBeenCalledWith('/ingredients', { query: { search: 'cà', limit: 8 }, signal, mockable: true })
    expect(result).toEqual([{ id: 5, name: 'Cà chua', isBasicPantry: false }])
  })
  it('drops rows without a valid integer id or a name', async () => {
    get.mockResolvedValue({ data: [{ id: 'x', name: 'a' }, { id: 3 }, { id: 4, name: 'Tôm' }] })
    expect((await ingredients.search('t')).map((i) => i.id)).toEqual([4])
  })
  it('returns [] for an unexpected body', async () => {
    get.mockResolvedValue({})
    expect(await ingredients.search('t')).toEqual([])
  })
})
