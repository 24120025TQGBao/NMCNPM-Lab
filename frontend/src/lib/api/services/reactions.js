import { put } from '../client'
import { mapReactionResult, unwrap } from '../mappers'

export const reactions = {
  // Contract 8.7: like, dislike hoặc null để bỏ cảm xúc.
  async set(postId, value, { signal } = {}) {
    if (value !== 'like' && value !== 'dislike' && value !== null) throw new TypeError("value chỉ nhận 'like', 'dislike' hoặc null")
    return mapReactionResult(unwrap(await put(`/posts/${encodeURIComponent(postId)}/reaction`, { value }, { auth: true, signal, mockable: true })))
  },
}
