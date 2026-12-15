import { describe, expect, it } from 'vitest'
import { safeRedirect, withRedirect } from './redirect'

describe('safeRedirect', () => {
  it('keeps internal paths', () => expect(safeRedirect('/posts/new?x=1')).toBe('/posts/new?x=1'))
  it.each(['https://evil.com', '//evil.com', '/\\evil.com', 'posts', null, undefined])('rejects %s', (v) => {
    expect(safeRedirect(v)).toBe('/')
  })
  it.each(['javascript:alert(1)', 'data:text/html,x', '/ok\nnext', '/ok\tnext', '', 5, {}])('rejects %j', (v) => {
    expect(safeRedirect(v)).toBe('/')
  })
  it('uses the given fallback', () => expect(safeRedirect('//x', '/home')).toBe('/home'))
  it('round-trips a path with query string through withRedirect', () => {
    const link = withRedirect('/login', '/posts/7?comment=15&x=a%20b')
    const value = new URLSearchParams(link.split('?')[1]).get('redirectTo')
    expect(value).toBe('/posts/7?comment=15&x=a%20b')
    expect(safeRedirect(value)).toBe(value)
  })
  it('builds login link', () => {
    expect(withRedirect('/login', '/posts/new')).toBe('/login?redirectTo=%2Fposts%2Fnew')
    expect(withRedirect('/login', '//x')).toBe('/login')
  })
})
