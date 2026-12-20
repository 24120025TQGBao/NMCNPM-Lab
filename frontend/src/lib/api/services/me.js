import { get, put } from '../client'
import { mapAllergies, mapPreferences, mapProfile, toAllergiesBody, toPreferencesBody, toProfileBody, unwrap } from '../mappers'

export const me = {
  // Luôn gọi API thật (không mockable). Trả nguyên hồ sơ như backend (cột DB: ten_hien_thi, vai_tro, trang_thai...)
  // vì useAuth/UserMenu/RequireRole đang đọc trực tiếp các cột này. ApiError.status: 403 = khóa, 409 = thiếu hồ sơ.
  async get({ signal } = {}) {
    return get('/me', { auth: true, signal })
  },
  // Contract 8.1. Lỗi: 401, 403 (tài khoản bị khóa), 409 PROFILE_NOT_FOUND, 400 (PUT).
  async getProfile({ signal } = {}) {
    return mapProfile(unwrap(await get('/me/profile', { auth: true, signal, mockable: true })))
  },
  // PUT phải gửi đủ ba trường (toProfileBody luôn gửi display_name, avatar_url, dietary_notes; null xóa giá trị).
  async updateProfile(input, { signal } = {}) {
    return mapProfile(unwrap(await put('/me/profile', toProfileBody(input), { auth: true, signal, mockable: true })))
  },
  async getAllergies({ signal } = {}) {
    return mapAllergies(unwrap(await get('/me/allergies', { auth: true, signal, mockable: true })))
  },
  // PUT thay thế toàn bộ: luôn gửi cả hai mảng (rỗng là []). Không bao giờ gửi user_id.
  async updateAllergies(input, { signal } = {}) {
    return mapAllergies(unwrap(await put('/me/allergies', toAllergiesBody(input), { auth: true, signal, mockable: true })))
  },
  // FS02: sở thích ăn uống (loại món và khẩu vị).
  async getPreferences({ signal } = {}) {
    return mapPreferences(unwrap(await get('/me/preferences', { auth: true, signal, mockable: true })))
  },
  async updatePreferences(input, { signal } = {}) {
    return mapPreferences(unwrap(await put('/me/preferences', toPreferencesBody(input), { auth: true, signal, mockable: true })))
  },
}
