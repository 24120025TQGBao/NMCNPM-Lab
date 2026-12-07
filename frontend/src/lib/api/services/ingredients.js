import { get } from '../client'
import { mapIngredientOption, unwrap } from '../mappers'

export const ingredients = {
  // GET /api/ingredients?search=&limit= (contract 7.2): search 1–50 ký tự, limit 1–20 (mặc định 8).
  // mockable: mock chỉ bật khi DEV && VITE_USE_MOCK === 'true', nên production luôn gọi API thật
  // (khác api/ingredientsApi.js dùng cờ VITE_USE_MOCK_API bật mặc định). Dùng cho trang hồ sơ vì ID nguyên liệu được lưu.
  async search(q, { limit, signal } = {}) {
    const rows = unwrap(await get('/ingredients', { query: { search: q, limit }, signal, mockable: true }))
    return (Array.isArray(rows) ? rows : []).map(mapIngredientOption).filter((item) => item.id !== null && item.name)
  },
}
