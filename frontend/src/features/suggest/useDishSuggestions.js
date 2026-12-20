import { useState, useEffect, useRef, useCallback } from 'react'
import { getSuggestions } from '../../api/suggestionsApi'
import { useSuggestSession } from './SuggestSessionContext'
import { useAllergyFilter } from '../allergy/useAllergyFilter'

export function useDishSuggestions() {
  const { state, dispatch } = useSuggestSession()
  const { chips, region, history, index, skippedIds } = state.suggest
  // FE14: bộ lọc dị ứng. Chưa sẵn sàng (đang khôi phục phiên đăng nhập, hoặc kết quả cũ chưa được xóa) thì không gọi API.
  const allergy = useAllergyFilter()
  const { ready, filterKey, groupIds, authenticated, requestRelogin } = allergy
  const filterKeyRef = useRef(filterKey)
  const fetchRef = useRef(null) // bản mới nhất của fetchNewDish, dùng để chạy lại sau khi đăng nhập lại
  useEffect(() => { filterKeyRef.current = filterKey })

  const [exploreNotice, setExploreNotice] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [isExhausted, setIsExhausted] = useState(false)

  // Ref để kiểm soát request mới nhất, tránh race condition (NFR-04)
  const requestIdRef = useRef(0)

  // Lấy món mới từ backend hoặc mock.
  // freshSession = true: phiên mới (đổi chip, vùng miền, xóa chọn, bắt đầu lại).
  // Khi đó KHÔNG dùng history cũ từ closure để exclude (QĐ 1.1, FR-15).
  const fetchNewDish = useCallback(
    async ({ explore = false, random = false, customChips, customRegion, freshSession = false, afterRelogin = false } = {}) => {
      const currentChips = customChips !== undefined ? customChips : chips
      const currentRegion = customRegion !== undefined ? customRegion : region
      const baseHistory = freshSession ? [] : history
      if (!ready || (explore && !authenticated)) return
      const keyAtStart = filterKeyRef.current

      setExploreNotice(null)
      setLoading(true)
      setError(null)
      const currentReqId = ++requestIdRef.current

      try {
        const exclude = baseHistory.map((d) => d.id)
        const dishes = await getSuggestions({
          exclude,
          explore,
          the: currentChips,
          random,
          limit: 1,
          vung_mien: currentRegion,
          allergyGroupIds: groupIds,
          authenticated,
        })

        if (currentReqId !== requestIdRef.current) return
        // Bộ lọc dị ứng đã đổi trong lúc chờ: bỏ kết quả cũ (vòng tự gọi lại sẽ lấy theo bộ lọc mới).
        if (filterKeyRef.current !== keyAtStart) return

        // A single exploration shares the session but never exhausts regular suggestions.
        if (explore && (!dishes?.length || exclude.includes(dishes[0].id))) {
          setExploreNotice('empty')
          return
        }
        if (!dishes || dishes.length === 0) {
          setIsExhausted(true)
        } else {
          const newDish = dishes[0]
          // Phòng thủ: nếu món trả về đã có trong phiên hiện tại thì coi như hết món (FR-13)
          if (baseHistory.some((d) => d.id === newDish.id)) {
            setIsExhausted(true)
          } else {
            setIsExhausted(false)
            dispatch({ type: 'PUSH_SUGGEST_HISTORY', payload: newDish })
          }
        }
      } catch (err) {
        if (currentReqId === requestIdRef.current && filterKeyRef.current === keyAtStart) {
          if (explore) {
            const missingPreferences = err?.status === 400 && err.code === 'VALIDATION_ERROR' &&
              /lưu sở thích/i.test(err.message)
            setExploreNotice(missingPreferences ? 'preferences' : 'failed')
          } else {
            setError(err?.message || 'Không thể tải gợi ý món ăn')
          }
          // 401 (token hết hạn): mở ReloginDialog, đăng nhập xong thì chạy lại đúng một lần.
          // Nếu lần chạy lại vẫn 401 thì chỉ hiện lỗi, không mở lại hộp thoại và không tự thử nữa.
          if (err?.status === 401 && authenticated && !afterRelogin) {
            requestRelogin(() => {
              if (filterKeyRef.current === keyAtStart) {
                return fetchRef.current({ explore, random, customChips, customRegion, freshSession, afterRelogin: true })
              }
            })
          }
        }
      } finally {
        if (currentReqId === requestIdRef.current) {
          setLoading(false)
        }
      }
    },
    [chips, region, history, dispatch, ready, groupIds, authenticated, requestRelogin]
  )
  useEffect(() => { fetchRef.current = fetchNewDish })

  // Vào tab lần đầu nếu chưa có history thì tự gọi (FR-10)
  useEffect(() => {
    if (ready && history.length === 0 && !isExhausted && !loading && !error) {
      fetchNewDish()
    }
  }, [ready, history.length, isExhausted, loading, error, fetchNewDish])

  // Gợi ý khác / Bỏ qua (FR-12, FR-14)
  const nextDish = useCallback(
    (isSkip = false) => {
      if (loading) return
      const currentDish = history[index]
      if (isSkip && currentDish) {
        dispatch({ type: 'SKIP_SUGGEST_DISH', payload: currentDish.id })
      }

      if (index < history.length - 1) {
        // Đã có trong lịch sử: chỉ tiến tới thẻ sau, KHÔNG gọi API (FR-14)
        dispatch({ type: 'SET_SUGGEST_INDEX', payload: index + 1 })
      } else {
        fetchNewDish()
      }
    },
    [index, history, loading, dispatch, fetchNewDish]
  )

  // Xem lại thẻ trước đó trong lịch sử (FR-14)
  const previousDish = useCallback(() => {
    if (loading || index <= 0) return
    setIsExhausted(false)
    dispatch({ type: 'SET_SUGGEST_INDEX', payload: index - 1 })
  }, [index, loading, dispatch])

  // Đổi chip hoàn cảnh: phiên mới (FR-15, QĐ 1.1)
  const toggleChip = useCallback(
    (chipId) => {
      const nextChips = chips.includes(chipId)
        ? chips.filter((c) => c !== chipId)
        : [...chips, chipId]

      setIsExhausted(false)
      dispatch({ type: 'SET_SUGGEST_CHIPS', payload: nextChips })
      fetchNewDish({ customChips: nextChips, freshSession: true })
    },
    [chips, dispatch, fetchNewDish]
  )

  // Chọn vùng miền (P1: FR-20): phiên mới
  const selectRegion = useCallback(
    (r) => {
      setIsExhausted(false)
      dispatch({ type: 'SET_SUGGEST_REGION', payload: r })
      fetchNewDish({ customRegion: r, freshSession: true })
    },
    [dispatch, fetchNewDish]
  )

  // Xóa toàn bộ chip: phiên mới
  const clearChips = useCallback(() => {
    setIsExhausted(false)
    dispatch({ type: 'SET_SUGGEST_CHIPS', payload: [] })
    dispatch({ type: 'SET_SUGGEST_REGION', payload: null })
    fetchNewDish({ customChips: [], customRegion: null, freshSession: true })
  }, [dispatch, fetchNewDish])

  // "Hôm nay ăn gì?": chọn ngẫu nhiên, vẫn giữ exclude của phiên hiện tại (FR-16)
  const randomDish = useCallback(() => {
    if (loading) return
    fetchNewDish({ random: true })
  }, [loading, fetchNewDish])

  // Thử lại khi có lỗi: giữ nguyên trạng thái phiên
  const retry = useCallback(() => {
    fetchNewDish()
  }, [fetchNewDish])

  // Bắt đầu lại: xóa lịch sử và lấy món đầu tiên của phiên mới
  const restart = useCallback(() => {
    setIsExhausted(false)
    dispatch({ type: 'RESET_SUGGEST_HISTORY' })
    fetchNewDish({ freshSession: true })
  }, [dispatch, fetchNewDish])

  // "Xem lại các món trước" khi đã hết món: hiện lại thẻ đang xem, không gọi API
  const reviewHistory = useCallback(() => {
    setIsExhausted(false)
  }, [])

  const currentDish = ready && index >= 0 && index < history.length ? history[index] : null
  const isCurrentSkipped = currentDish ? skippedIds.includes(currentDish.id) : false

  return {
    currentDish,
    canExplore: authenticated && ready,
    exploreNotice,
    exploreDish: () => !loading && fetchNewDish({ explore: true }),
    isCurrentSkipped,
    chips,
    region,
    history,
    index,
    loading: loading || !ready,
    error,
    isExhausted,
    nextDish,
    previousDish,
    toggleChip,
    selectRegion,
    clearChips,
    randomDish,
    retry,
    restart,
    reviewHistory,
  }
}
