import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { useSuggestSession } from '../suggest/SuggestSessionContext'
import { AllergyFilterContext } from './allergyFilterContext'
import { loadGuestGroups, normalizeGroupIds, saveGuestGroups } from './guestAllergyStorage'

// FE14: nguồn duy nhất cho bộ lọc dị ứng của hai tab gợi ý.
//  - Thành viên: chỉ gửi Bearer, backend lọc theo hồ sơ. Lựa chọn tạm của khách KHÔNG được gửi.
//  - Khách (hoặc tài khoản bị chặn): gửi allergy_group_ids lấy từ sessionStorage.
//  - Khi bộ lọc đổi (chọn nhóm, đăng nhập/đăng xuất, sửa hồ sơ) thì xóa kết quả cũ của phiên gợi ý,
//    để không bao giờ hiện món đã lọc theo điều kiện khác.
export function AllergyFilterProvider({ children }) {
  const { status } = useAuth()
  const { state, dispatch } = useSuggestSession()
  const [guestGroupIds, setGuestGroupIdsState] = useState(loadGuestGroups)

  const authResolved = status !== 'loading'
  const authenticated = status === 'member'
  const mode = authenticated ? 'profile' : guestGroupIds.length > 0 ? 'guest' : 'none'
  const filterKey = authenticated ? 'profile' : `guest:${guestGroupIds.join(',')}`

  useEffect(() => {
    if (authResolved) dispatch({ type: 'SYNC_ALLERGY_KEY', payload: filterKey })
  }, [authResolved, filterKey, dispatch])

  const setGroupIds = useCallback((ids) => {
    const next = normalizeGroupIds(ids)
    setGuestGroupIdsState(next)
    saveGuestGroups(next)
  }, [])
  const profileChanged = useCallback(() => dispatch({ type: 'RESET_ALLERGY_RESULTS' }), [dispatch])

  const ready = authResolved && state.allergyKey === filterKey
  const value = useMemo(() => ({
    provided: true, ready, mode, authenticated, filterKey,
    groupIds: authenticated ? [] : guestGroupIds,
    setGroupIds, profileChanged,
  }), [ready, mode, authenticated, filterKey, guestGroupIds, setGroupIds, profileChanged])

  return <AllergyFilterContext.Provider value={value}>{children}</AllergyFilterContext.Provider>
}
