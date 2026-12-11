import { describe, expect, it } from 'vitest'
import { MAX_DIETARY_NOTES_LENGTH, MAX_DISPLAY_NAME_LENGTH } from '../../lib/config'
import { isHttpUrl, validateProfile } from './profileValidation'

describe('validateProfile', () => {
  it('accepts a minimal valid profile', () => {
    expect(validateProfile({ displayName: 'Minh', avatarUrl: '', dietaryNotes: '' })).toEqual({})
  })
  it('requires a display name after trimming', () => {
    expect(validateProfile({ displayName: '   ' }).displayName).toBe('Nhập tên hiển thị.')
  })
  it('limits the display name by characters', () => {
    expect(validateProfile({ displayName: 'a'.repeat(MAX_DISPLAY_NAME_LENGTH) })).toEqual({})
    expect(validateProfile({ displayName: 'a'.repeat(MAX_DISPLAY_NAME_LENGTH + 1) }).displayName).toContain(String(MAX_DISPLAY_NAME_LENGTH))
    // Mỗi emoji là một ký tự dù chiếm 2 đơn vị UTF-16.
    expect(validateProfile({ displayName: '🍜'.repeat(MAX_DISPLAY_NAME_LENGTH) })).toEqual({})
  })
  it('accepts only http(s) avatar URLs or blank', () => {
    expect(validateProfile({ displayName: 'a', avatarUrl: 'https://x.test/a.png' })).toEqual({})
    expect(validateProfile({ displayName: 'a', avatarUrl: ' http://x.test/a.png ' })).toEqual({})
    for (const bad of ['ftp://x.test/a.png', 'javascript:alert(1)', 'x.test/a.png', 'https://', 'data:image/png;base64,AAAA']) {
      expect(validateProfile({ displayName: 'a', avatarUrl: bad }).avatarUrl).toBeTruthy()
    }
  })
  it('limits dietary notes to 2000 characters, blank is fine', () => {
    expect(validateProfile({ displayName: 'a', dietaryNotes: 'x'.repeat(MAX_DIETARY_NOTES_LENGTH) })).toEqual({})
    expect(validateProfile({ displayName: 'a', dietaryNotes: 'x'.repeat(MAX_DIETARY_NOTES_LENGTH + 1) }).dietaryNotes).toBeTruthy()
    expect(validateProfile({ displayName: 'a', dietaryNotes: '   ' })).toEqual({})
  })
  it('isHttpUrl rejects non-URLs', () => {
    expect(isHttpUrl('not a url')).toBe(false)
    expect(isHttpUrl('https://x.test')).toBe(true)
  })
})
