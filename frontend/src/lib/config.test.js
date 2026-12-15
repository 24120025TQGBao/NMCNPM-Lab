import { afterEach, describe, expect, it, vi } from 'vitest'

async function load(env) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  return (await import('./config')).COMMENT_REPLIES_ENABLED
}

afterEach(() => vi.unstubAllEnvs())

describe('COMMENT_REPLIES_ENABLED', () => {
  it('is off by default', async () => {
    expect(await load({ VITE_USE_MOCK: '', VITE_COMMENT_REPLIES: '' })).toBe(false)
  })
  it('is on with DEV and VITE_USE_MOCK=true', async () => {
    expect(await load({ DEV: true, VITE_USE_MOCK: 'true', VITE_COMMENT_REPLIES: '' })).toBe(true)
  })
  it('is off with VITE_USE_MOCK=true outside DEV (production build)', async () => {
    expect(await load({ DEV: false, VITE_USE_MOCK: 'true', VITE_COMMENT_REPLIES: '' })).toBe(false)
  })
  it('is on with VITE_COMMENT_REPLIES=true even in production', async () => {
    expect(await load({ DEV: false, VITE_USE_MOCK: '', VITE_COMMENT_REPLIES: 'true' })).toBe(true)
  })
  it('ignores other values of VITE_COMMENT_REPLIES', async () => {
    expect(await load({ DEV: false, VITE_USE_MOCK: '', VITE_COMMENT_REPLIES: '1' })).toBe(false)
  })
})
