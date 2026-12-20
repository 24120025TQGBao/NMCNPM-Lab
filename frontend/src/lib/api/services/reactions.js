import { put } from '../client'
import { mapReactionResult, unwrap } from '../mappers'

export const reactions = {
  // Contract 8.7: like hoặc null để bỏ thích.
  async set(postId, value, { signal } = {}) {
    if (value !== 'like' && value !== null) throw new TypeError("value chỉ nhận 'like' hoặc null")
    return mapReactionResult(unwrap(await put(`/posts/${encodeURIComponent(postId)}/reaction`, { value }, { auth: true, signal, mockable: true })))
  },
}
