import { get } from '../client'
import { unwrap } from '../mappers'

export const restaurantsRead = {
  list({ dishId, q, lat, lng, radiusM, priceMin, priceMax, page = 1, limit = 20, signal } = {}) {
    return get('/restaurants', { query: {
      dish_id: dishId, q, lat, lng, radius_m: radiusM,
      price_min: priceMin, price_max: priceMax, page, limit,
    }, signal })
  },
  detail(id, { signal } = {}) {
    return get(`/restaurants/${encodeURIComponent(id)}`, { signal }).then(unwrap)
  },
}
