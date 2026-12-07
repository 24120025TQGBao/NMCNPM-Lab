import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { ReloginDialog } from '../auth/ReloginDialog'
import { useSuggestSession } from '../suggest/SuggestSessionContext'
import { AllergyFilterContext } from './allergyFilterContext'
import { loadGuestGroups, normalizeGroupIds, saveGuestGroups } from './guestAllergyStorage'

// FE14: nguồn duy nhất cho bộ lọc dị ứng của hai tab gợi ý.
//  - Thành viên: chỉ gửi Bearer, backend lọc theo hồ sơ. Lựa chọn tạm của khách KHÔNG được gửi.
//  - Khách (hoặc tài khoản bị chặn): gửi allergy_group_ids lấy từ sessionStorage.
//  - Khi bộ lọc đổi (chọn nhóm, đăng nhập/đăng xuất, sửa hồ sơ) thì xóa kết quả cũ của phiên gợi ý,
//    để không bao giờ hiện món đã lọc theo điều kiện khác.
export function AllergyFilterProvider({ children }) {
  const { status, session } = useAuth()
  const { state, dispatch } = useSuggestSession()
  const [guestGroupIds, setGuestGroupIdsState] = useState(loadGuestGroups)
  const [relogin, setRelogin] = useState(null) // { retry } khi hai tab gợi ý nhận 401

  const authResolved = status !== 'loading'
  const authenticated = status === 'member'
  const mode = authenticated ? 'profile' : guestGroupIds.length > 0 ? 'guest' : 'none'
  // Kèm ID người dùng: đăng nhập lại bằng tài khoản khác thì hồ sơ dị ứng khác, kết quả cũ phải bị xóa.
  const filterKey = authenticated ? `profile:${session?.user?.id ?? ''}` : `guest:${guestGroupIds.join(',')}`

  useEffect(() => {
    if (authResolved) dispatch({ type: 'SYNC_ALLERGY_KEY', payload: filterKey })
  }, [authResolved, filterKey, dispatch])

  const setGroupIds = useCallback((ids) => {
    const next = normalizeGroupIds(ids)
    setGuestGroupIdsState(next)
    saveGuestGroups(next)
  }, [])
  const profileChanged = useCallback(() => dispatch({ type: 'RESET_ALLERGY_RESULTS' }), [dispatch])

  // 401 từ hai tab gợi ý: dùng lại ReloginDialog như các trang khác. Chạy lại đúng một lần sau khi đăng nhập xong.
  const requestRelogin = useCallback((retry) => setRelogin((open) => open ?? { retry }), [])

  const ready = authResolved && state.allergyKey === filterKey
  const value = useMemo(() => ({
    provided: true, ready, mode, authenticated, filterKey,
    groupIds: authenticated ? [] : guestGroupIds,
    setGroupIds, profileChanged, requestRelogin,
  }), [ready, mode, authenticated, filterKey, guestGroupIds, setGroupIds, profileChanged, requestRelogin])

  return (
    <AllergyFilterContext.Provider value={value}>
      {children}
      {relogin && (
        <ReloginDialog
          onCancel={() => setRelogin(null)}
          onSuccess={() => { const { retry } = relogin; setRelogin(null); retry() }}
        />
      )}
    </AllergyFilterContext.Provider>
  )
}
