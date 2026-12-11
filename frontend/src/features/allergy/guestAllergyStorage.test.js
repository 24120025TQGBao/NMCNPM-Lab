import { afterEach, describe, expect, it, vi } from 'vitest'
import { GUEST_ALLERGY_STORAGE_KEY, loadGuestGroups, normalizeGroupIds, saveGuestGroups } from './guestAllergyStorage'

afterEach(() => { sessionStorage.clear(); vi.restoreAllMocks() })

describe('guestAllergyStorage', () => {
  it('uses the agreed sessionStorage key', () => {
    expect(GUEST_ALLERGY_STORAGE_KEY).toBe('hnag.guestAllergyGroups')
  })

  it('saves and restores a selection (sorted, no duplicates)', () => {
    saveGuestGroups(normalizeGroupIds([5, 2, 5, 9]))
    expect(sessionStorage.getItem('hnag.guestAllergyGroups')).toBe('[2,5,9]')
    expect(loadGuestGroups()).toEqual([2, 5, 9])
  })

  it('removes the key when the selection is cleared', () => {
    saveGuestGroups([3])
    saveGuestGroups([])
    expect(sessionStorage.getItem('hnag.guestAllergyGroups')).toBeNull()
    expect(loadGuestGroups()).toEqual([])
  })

  it.each([
    ['broken JSON', '{nope'],
    ['not an array', '{"a":1}'],
    ['a string', '"2,3"'],
  ])('ignores %s', (_label, raw) => {
    sessionStorage.setItem('hnag.guestAllergyGroups', raw)
    expect(loadGuestGroups()).toEqual([])
  })

  it('drops invalid IDs from a stored value', () => {
    sessionStorage.setItem('hnag.guestAllergyGroups', JSON.stringify([2, '3', 0, -1, 1.5, null, 2, 7]))
    expect(loadGuestGroups()).toEqual([2, 7])
  })

  it('does not throw when sessionStorage is blocked (read or write)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('quota', 'QuotaExceededError') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    expect(loadGuestGroups()).toEqual([])
    expect(() => saveGuestGroups([1])).not.toThrow()
    expect(() => saveGuestGroups([])).not.toThrow()
  })
})
