import { put } from '../client'
import { mapReactionResult, unwrap } from '../mappers'

export const reactions = {
  // PUT /api/posts/:id/reaction body { value: 'like' | null } (BE19). Contract 8.7 còn có 'dislike' nhưng BE19 chưa nhận
  // và giao diện chưa có nút Không thích, nên chỉ cho phép 'like' hoặc null (bỏ thích).
  // Trả { myReaction, likeCount, dislikeCount } (BE19 không có dislike_count nên dislikeCount là null).
  async set(postId, value, { signal } = {}) {
    if (value !== 'like' && value !== null) throw new TypeError("value chỉ nhận 'like' hoặc null")
    return mapReactionResult(unwrap(await put(`/posts/${encodeURIComponent(postId)}/reaction`, { value }, { auth: true, signal, mockable: true })))
  },
}
