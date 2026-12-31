import { del, get, put } from '../client'
import { mapSavedDish, mapSavedDishList, unwrap } from '../mappers'

const id = encodeURIComponent

export const savedDishes = {
  async list({ signal } = {}) {
    return mapSavedDishList(await get('/me/saved-dishes', { auth: true, signal, mockable: true }))
  },
  async save(dishId, { signal } = {}) {
    return mapSavedDish(unwrap(await put(`/me/saved-dishes/${id(dishId)}`, undefined, { auth: true, signal, mockable: true })))
  },
  async remove(dishId, { signal } = {}) {
    await del(`/me/saved-dishes/${id(dishId)}`, { auth: true, signal, mockable: true })
  },
}
