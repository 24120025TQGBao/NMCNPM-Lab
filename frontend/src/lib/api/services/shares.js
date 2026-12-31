import { post } from '../client'
import { mapShareResult, unwrap } from '../mappers'

export const shares = {
  // POST /api/posts/:id/share (BE19, chưa có trong contract). Cần đăng nhập. Mỗi lần gọi ghi một lượt chia sẻ.
  // Trả { shareCount, shareUrl }.
  async create(postId, { signal } = {}) {
    return mapShareResult(unwrap(await post(`/posts/${encodeURIComponent(postId)}/share`, undefined, { auth: true, signal, mockable: true })))
  },
}
