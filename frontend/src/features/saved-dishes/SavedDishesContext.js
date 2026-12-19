import { createContext, useContext } from 'react'

const EMPTY_SET = new Set()

const FALLBACK_CONTEXT = {
  items: [],
  savedIds: EMPTY_SET,
  loading: false,
  loaded: false,
  error: '',
  isSaved: () => false,
  isPending: () => false,
  reload: async () => {},
  saveDish: async () => null,
  removeSavedDish: async () => {},
  toggleSavedDish: async () => false,
}

export const SavedDishesContext = createContext(FALLBACK_CONTEXT)

export function useSavedDishes() {
  return useContext(SavedDishesContext)
}
