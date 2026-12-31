import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: 't', user: { id: 'u1', user_metadata: { display_name: 'Tester' } } } } }) } },
}))

let fetchMock
beforeEach(() => {
  vi.resetModules()
  fetchMock = vi.fn(() => Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve({ data: [], meta: { page: 1, limit: 20, total: 0 } }) }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

async function load() {
  const services = await import('./index')
  const mock = await import('./mock/server')
  mock.configureMock({ latencyMs: 0 })
  return services
}

describe('VITE_USE_MOCK gate (DEV is true under Vitest)', () => {
  it('uses the mock for mockable services when VITE_USE_MOCK is "true", never touching the network', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true')
    const { posts } = await load()
    const page = await posts.list({ limit: 50 })
    expect(page.data.length).toBeGreaterThan(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('goes to the network for the same service when VITE_USE_MOCK is "false"', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    const { posts } = await load()
    await posts.list()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/posts')
  })

  it('sends the selected ingredient roles in the POST /api/posts JSON body', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    const { posts } = await load()
    await posts.create({
      dishId: 17,
      title: 'Phở bò',
      ingredients: [
        { name: 'Xương bò', quantity: 1, unit: 'kg', role: 'PRIMARY' },
        { name: 'Muối', toTaste: true, role: 'SECONDARY' },
      ],
      steps: [{ content: 'Ninh xương' }],
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [[url, options]] = fetchMock.mock.calls
    expect(url).toBe('/api/posts')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body).ingredients).toEqual([
      { name: 'Xương bò', quantity: 1, unit: 'kg', role: 'PRIMARY' },
      { name: 'Muối', quantity: null, unit: null, role: 'SECONDARY' },
    ])
  })

  it.each(['true', 'false'])('dishes.list and me.get always call the real API (VITE_USE_MOCK=%s)', async (flag) => {
    vi.stubEnv('VITE_USE_MOCK', flag)
    const { dishes, me } = await load()
    await dishes.list()
    await me.get()
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/dishes', '/api/me'])
  })

  it('treats any value other than the exact string "true" as off', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'TRUE')
    const { posts } = await load()
    await posts.list()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('runs the entire catalog through mock in dev, including search filters and metadata', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true')
    const { dishes, recipes } = await load()
    const found = await dishes.search({ search: 'PHO BO', category: 'MON_NUOC', flavor: 'THANH', maxCookTime: 60, page: 1, limit: 12 })
    expect(found.data.map((dish) => dish.name)).toEqual(['Phở bò'])
    expect((await dishes.categories())[0]).toHaveProperty('code')
    expect(await dishes.get(101)).toMatchObject({ name: 'Phở bò', description: 'Món phở truyền thống Việt Nam' })
    expect((await recipes.listByDish(101)).data[0]).toMatchObject({ servings: 4 })
    expect(await recipes.get(501)).toMatchObject({ servings: 4, prepTimeMinutes: 180 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends catalog filter names and pagination unchanged to BE09 when mock is off', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    const { dishes } = await load()
    await dishes.search({ search: 'pho bo', category: 'MON_NUOC', flavor: 'CAY', maxCookTime: 30, page: 2, limit: 12 })
    const url = new URL(fetchMock.mock.calls[0][0], 'http://localhost')
    expect(url.pathname).toBe('/api/dishes')
    expect(Object.fromEntries(url.searchParams)).toEqual({ search: 'pho bo', category: 'MON_NUOC', flavor: 'CAY', max_cook_time: '30', page: '2', limit: '12' })
  })

  it('errors from the mock go through the same ApiError normalization', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true')
    const { posts } = await load()
    const err = await posts.get(999999).catch((e) => e)
    expect(err).toMatchObject({ status: 404, code: 'NOT_FOUND' })
  })

  it('maps validation details from the mock to fields', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true')
    const { posts } = await load()
    const err = await posts.create({ dishId: 1, title: 'x', ingredients: [], steps: [] }).catch((e) => e)
    expect(err.status).toBe(400)
    expect(Object.keys(err.fields)).toEqual(expect.arrayContaining(['title', 'ingredients', 'steps']))
  })
})
