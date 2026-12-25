import { del, get, post, put } from '../client'
import { unwrap } from '../mappers'

const id = encodeURIComponent

// BE20 section 10.1–10.5. Read endpoints wait for BE22's section 10.10.
export const restaurants = {
  create(input, { signal } = {}) {
    return post('/restaurants', input, { auth: true, signal }).then(unwrap)
  },
  update(restaurantId, input, { signal } = {}) {
    return put(`/restaurants/${id(restaurantId)}`, input, { auth: true, signal }).then(unwrap)
  },
  remove(restaurantId, { signal } = {}) {
    return del(`/restaurants/${id(restaurantId)}`, { auth: true, signal })
  },
  setMenuPrice(restaurantId, dishId, price, { signal } = {}) {
    return put(`/restaurants/${id(restaurantId)}/menu/${id(dishId)}`, { price }, { auth: true, signal }).then(unwrap)
  },
  removeMenuItem(restaurantId, dishId, { signal } = {}) {
    return del(`/restaurants/${id(restaurantId)}/menu/${id(dishId)}`, { auth: true, signal })
  },
  mine({ page, limit, signal } = {}) {
    return get('/me/restaurants', { query: { page, limit }, auth: true, signal })
  },
  detail(restaurantId, { signal } = {}) {
    return get(`/restaurants/${id(restaurantId)}`, { signal }).then(unwrap)
  },
}
