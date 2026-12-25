import { get, post } from '../client'
import { mapPostPage, mapPostDetail, unwrap } from '../mappers'

export const reviews = {
  create(input, { signal } = {}) {
    return post('/posts', { type: 'REVIEW', ...input }, { auth: true, signal }).then((body) => mapPostDetail(unwrap(body)))
  },
  byRestaurant(id, { page = 1, limit = 20, signal } = {}) {
    return get(`/restaurants/${encodeURIComponent(id)}/reviews`, { query: { page, limit }, signal }).then((body) => {
      const mapped = mapPostPage(body)
      return { ...mapped, data: mapped.data.map((review) => ({ ...review, type: 'REVIEW' })), summary: body.summary }
    })
  },
}
