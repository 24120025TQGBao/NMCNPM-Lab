// FE14: lựa chọn nhóm dị ứng tạm thời của khách, lưu trong sessionStorage (mất khi đóng tab).
export const GUEST_ALLERGY_STORAGE_KEY = 'hnag.guestAllergyGroups'
const MAX_GROUPS = 1000 // khớp giới hạn của backend (allergy_group_ids)

// Chuẩn hóa: số nguyên dương, không trùng, sắp xếp tăng dần (khóa ổn định cho request và cho phiên).
export function normalizeGroupIds(value) {
  if (!Array.isArray(value)) return []
  const ids = value.filter((id) => Number.isSafeInteger(id) && id > 0)
  return [...new Set(ids)].sort((a, b) => a - b).slice(0, MAX_GROUPS)
}

// Bị chặn, rỗng, hỏng hoặc sai kiểu đều trả [] và không ném lỗi.
export function loadGuestGroups() {
  try {
    const raw = window.sessionStorage.getItem(GUEST_ALLERGY_STORAGE_KEY)
    return raw ? normalizeGroupIds(JSON.parse(raw)) : []
  } catch {
    return []
  }
}

export function saveGuestGroups(ids) {
  try {
    if (ids.length === 0) window.sessionStorage.removeItem(GUEST_ALLERGY_STORAGE_KEY)
    else window.sessionStorage.setItem(GUEST_ALLERGY_STORAGE_KEY, JSON.stringify(ids))
  } catch {
    // sessionStorage bị chặn hoặc đầy: vẫn dùng được trong phiên hiện tại, chỉ không giữ lại khi tải lại trang.
  }
}
