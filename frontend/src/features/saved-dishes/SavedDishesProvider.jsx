import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { savedDishes as savedDishesApi } from '../../lib/api'
import { AuthContext } from '../auth/AuthContext'
import { vi } from '../../i18n/vi'
import { SavedDishesContext } from './SavedDishesContext'

function normalizeId(dishId) {
  const num = Number(dishId)
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

function dedupeItems(list) {
  const seen = new Set()
  const result = []
  for (const item of list) {
    const id = normalizeId(item?.dishId)
    if (id === null || seen.has(id)) continue
    seen.add(id)
    result.push({ ...item, dishId: id })
  }
  return result
}

export function SavedDishesProvider({ children }) {
  const auth = useContext(AuthContext)
  const isMember = auth?.status === 'member'
  const sessionKey = isMember ? (auth?.user?.id ?? auth?.profile?.ma_nd ?? '__member__') : null

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [pendingIds, setPendingIds] = useState(() => new Set())

  const pendingRef = useRef(new Set())
  const fetchControllerRef = useRef(null)
  const savedIds = useMemo(() => new Set(items.map((item) => item.dishId)), [items])
  const savedIdsRef = useRef(savedIds)

  useEffect(() => {
    savedIdsRef.current = savedIds
  }, [savedIds])

  const reload = useCallback(async () => {
    if (!sessionKey) return
    fetchControllerRef.current?.abort()
    const controller = new AbortController()
    fetchControllerRef.current = controller
    setLoading(true)
    setError('')
    try {
      const list = await savedDishesApi.list({ signal: controller.signal })
      if (controller.signal.aborted) return
      setItems(dedupeItems(list))
      setLoaded(true)
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'AbortError') return
      setError(vi.savedDishes.loadFailed)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [sessionKey])

  useEffect(() => {
    if (!sessionKey) {
      fetchControllerRef.current?.abort()
      pendingRef.current = new Set()
      setItems([])
      setLoading(false)
      setLoaded(false)
      setError('')
      setPendingIds(new Set())
      return
    }
    reload()
    return () => {
      fetchControllerRef.current?.abort()
    }
  }, [sessionKey, reload])

  const markPending = useCallback((id, active) => {
    const next = new Set(pendingRef.current)
    if (active) next.add(id)
    else next.delete(id)
    pendingRef.current = next
    setPendingIds(next)
  }, [])

  const saveDish = useCallback(async (dishId, fallbackDish) => {
    const id = normalizeId(dishId)
    if (id === null || pendingRef.current.has(id)) return null
    markPending(id, true)
    try {
      const saved = await savedDishesApi.save(id)
      const item = saved
        ? { ...saved, dishId: normalizeId(saved.dishId) ?? id }
        : {
          dishId: id,
          name: fallbackDish?.name ?? null,
          imageUrl: fallbackDish?.imageUrl ?? null,
          unavailable: false,
        }
      setItems((prev) => dedupeItems([item, ...prev]))
      return item
    } finally {
      markPending(id, false)
    }
  }, [markPending])

  const removeSavedDish = useCallback(async (dishId) => {
    const id = normalizeId(dishId)
    if (id === null || pendingRef.current.has(id)) return
    markPending(id, true)
    try {
      await savedDishesApi.remove(id)
      setItems((prev) => prev.filter((item) => item.dishId !== id))
    } finally {
      markPending(id, false)
    }
  }, [markPending])

  const toggleSavedDish = useCallback(async (dishId, fallbackDish) => {
    const id = normalizeId(dishId)
    if (id === null || pendingRef.current.has(id)) return savedIdsRef.current.has(id)
    if (savedIdsRef.current.has(id)) {
      await removeSavedDish(id)
      return false
    }
    await saveDish(id, fallbackDish)
    return true
  }, [removeSavedDish, saveDish])

  const value = useMemo(() => ({
    items,
    savedIds,
    loading,
    loaded,
    error,
    isSaved: (dishId) => {
      const id = normalizeId(dishId)
      return id !== null && savedIds.has(id)
    },
    isPending: (dishId) => {
      const id = normalizeId(dishId)
      return id !== null && pendingIds.has(id)
    },
    reload,
    saveDish,
    removeSavedDish,
    toggleSavedDish,
  }), [items, savedIds, loading, loaded, error, pendingIds, reload, saveDish, removeSavedDish, toggleSavedDish])

  return <SavedDishesContext.Provider value={value}>{children}</SavedDishesContext.Provider>
}
