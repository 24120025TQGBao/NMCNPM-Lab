import { afterEach, describe, expect, it } from 'vitest'
import { initialSessionState, loadSession, sessionReducer, STORAGE_KEY } from './sessionReducer'

afterEach(() => sessionStorage.clear())

const filled = {
  ...initialSessionState,
  allergyKey: 'guest:2',
  suggest: { chips: ['TROI_MUA'], region: 'NAM', history: [{ id: 1 }, { id: 2 }], index: 1, skippedIds: [1] },
  match: { ingredients: [{ id: 5, name: 'Tôm' }], pantry: false, results: [{ id: 9 }], queryKey: '5|false', pinnedIds: [5], shoppingDishIds: [9] },
}

describe('allergy key (FE14)', () => {
  it('SYNC_ALLERGY_KEY with a different key clears results but keeps the user choices', () => {
    const next = sessionReducer(filled, { type: 'SYNC_ALLERGY_KEY', payload: 'profile' })
    expect(next.allergyKey).toBe('profile')
    expect(next.suggest).toEqual({ chips: ['TROI_MUA'], region: 'NAM', history: [], index: -1, skippedIds: [] })
    expect(next.match).toMatchObject({ ingredients: [{ id: 5, name: 'Tôm' }], pantry: false, results: null, queryKey: null, shoppingDishIds: [] })
  })

  it('SYNC_ALLERGY_KEY with the same key changes nothing (same object)', () => {
    expect(sessionReducer(filled, { type: 'SYNC_ALLERGY_KEY', payload: 'guest:2' })).toBe(filled)
  })

  it('a session saved before FE14 (no key) is cleared on first sync', () => {
    const legacy = { ...filled, allergyKey: null }
    const next = sessionReducer(legacy, { type: 'SYNC_ALLERGY_KEY', payload: 'guest:' })
    expect(next.suggest.history).toEqual([])
    expect(next.match.results).toBeNull()
  })

  it('RESET_ALLERGY_RESULTS clears results and keeps the key', () => {
    const next = sessionReducer(filled, { type: 'RESET_ALLERGY_RESULTS' })
    expect(next.allergyKey).toBe('guest:2')
    expect(next.suggest.history).toEqual([])
    expect(next.match.results).toBeNull()
  })

  it('loadSession restores the key and ignores a non-string key', () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ allergyKey: 'guest:2,5' }))
    expect(loadSession().allergyKey).toBe('guest:2,5')
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ allergyKey: 7 }))
    expect(loadSession().allergyKey).toBeNull()
  })
})
