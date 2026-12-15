import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/api/client', () => ({ get: vi.fn() }))

// USE_MOCK được tính một lần khi nạp module, nên nạp lại module sau mỗi lần đặt biến môi trường.
async function load(env) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  const { get } = await import('../lib/api/client')
  get.mockReset()
  get.mockResolvedValue({ data: [] })
  const suggestions = await import('./suggestionsApi')
  const match = await import('./dishMatchApi')
  return { get, ...suggestions, ...match }
}

beforeEach(() => vi.useRealTimers())
afterEach(() => vi.unstubAllEnvs())

describe.each([
  ['getSuggestions', (m) => m.getSuggestions({ limit: 1 }), '/suggestions'],
  ['matchDishes', (m) => m.matchDishes({ ingredients: [1, 2] }), '/dishes/match'],
])('%s mock gate', (_name, call, path) => {
  it('production (DEV=false) always calls the real API, even with VITE_USE_MOCK_API unset or "true"', async () => {
    for (const flag of ['', 'true']) {
      const m = await load({ DEV: false, VITE_USE_MOCK_API: flag })
      await call(m)
      expect(m.get).toHaveBeenCalledTimes(1)
      expect(m.get.mock.calls[0][0]).toBe(path)
    }
  })

  it('DEV with an explicit true flag uses the mock (no network call)', async () => {
    const m = await load({ DEV: true, VITE_USE_MOCK_API: 'true' })
    await call(m)
    expect(m.get).not.toHaveBeenCalled()
  })

  it('DEV with VITE_USE_MOCK_API=false calls the real API', async () => {
    const m = await load({ DEV: true, VITE_USE_MOCK_API: 'false' })
    await call(m)
    expect(m.get).toHaveBeenCalledTimes(1)
    expect(m.get.mock.calls[0][0]).toBe(path)
  })
})
