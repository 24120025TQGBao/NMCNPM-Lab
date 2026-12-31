import { get } from '../client'
import { mapDishAttribute, unwrap } from '../mappers'

export const dishAttributes = {
  // GET /api/dish-attributes (công khai) → [{ id, group: 'CATEGORY' | 'FLAVOR', name }].
  async list({ signal } = {}) {
    const rows = unwrap(await get('/dish-attributes', { signal, mockable: true }))
    return (Array.isArray(rows) ? rows : [])
      .map(mapDishAttribute)
      .filter((item) => item.id !== null && item.group !== null && item.name)
  },
}
