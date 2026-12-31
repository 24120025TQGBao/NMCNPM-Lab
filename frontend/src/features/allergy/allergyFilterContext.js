import { createContext } from 'react'

// Giá trị mặc định khi chưa có provider (ví dụ test một component riêng): không lọc, sẵn sàng.
export const defaultAllergyFilter = {
  provided: false,
  ready: true,
  mode: 'none', // none | guest | profile
  authenticated: false,
  groupIds: [],
  filterKey: 'none',
  setGroupIds: () => {},
  profileChanged: () => {},
  requestRelogin: () => {},
}

export const AllergyFilterContext = createContext(defaultAllergyFilter)
