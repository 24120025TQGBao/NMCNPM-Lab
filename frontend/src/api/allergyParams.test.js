import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/api/client', () => ({ get: vi.fn() }))

// Chạy như production (DEV=false) để đi qua nhánh gọi API thật.
async function load() {
  vi.resetModules()
  vi.stubEnv('DEV', false)
  const { get } = await import('../lib/api/client')
  get.mockReset()
  get.mockResolvedValue({ data: [] })
  const { getSuggestions } = await import('./suggestionsApi')
  const { matchDishes } = await import('./dishMatchApi')
  return { get, getSuggestions, matchDishes }
}
afterEach(() => vi.unstubAllEnvs())

describe.each([
  ['getSuggestions', '/suggestions', (m, extra) => m.getSuggestions({ limit: 1, ...extra })],
  ['matchDishes', '/dishes/match', (m, extra) => m.matchDishes({ ingredients: [1, 2], ...extra })],
])('%s allergy params', (_name, path, call) => {
  it('guest with groups: sends allergy_group_ids as CSV and no Bearer', async () => {
    const m = await load()
    await call(m, { allergyGroupIds: [2, 5], authenticated: false })
    const [calledPath, options] = m.get.mock.calls[0]
    expect(calledPath).toBe(path)
    expect(options.query.allergy_group_ids).toBe('2,5')
    expect(options.auth).toBe(false)
  })

  it('guest without groups: no allergy_group_ids at all', async () => {
    const m = await load()
    await call(m, { allergyGroupIds: [], authenticated: false })
    expect(m.get.mock.calls[0][1].query.allergy_group_ids).toBeUndefined()
    await call(m, {})
    expect(m.get.mock.calls[1][1].query.allergy_group_ids).toBeUndefined()
  })

  it('member: sends only the Bearer token and never the temporary guest choice', async () => {
    const m = await load()
    await call(m, { allergyGroupIds: [2, 5], authenticated: true })
    const options = m.get.mock.calls[0][1]
    expect(options.auth).toBe(true)
    expect(options.query.allergy_group_ids).toBeUndefined()
  })
})
