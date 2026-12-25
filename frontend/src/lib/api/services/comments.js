import { del, get, post, put } from '../client'
import { mapComment, mapPage, unwrap } from '../mappers'

const id = encodeURIComponent

export const comments = {
  // GET /api/posts/:id/comments (contract 8.5): danh sách phẳng, có parent_id, cũ trước. Công khai.
  // BACKEND CHƯA CÓ (BE19 không làm route này): ở production sẽ lỗi 404, giao diện phải chịu được.
  async list(postId, { page, limit, signal } = {}) {
    return mapPage(await get(`/posts/${id(postId)}/comments`, { query: { page, limit }, signal, mockable: true }), mapComment)
  },
  // POST /api/posts/:id/comments body { content, parent_id? } (cần đăng nhập). parent_id chỉ gửi khi có.
  // BE19 hiện BỎ QUA parent_id (lưu thành bình luận gốc) và không trả parent_id; khi response thiếu parent_id
  // mà ta có gửi thì giữ parentId đã gửi để phiên hiện tại hiển thị đúng chỗ (cần Châu bổ sung, xem fe17.md).
  async create(postId, { content, parentId } = {}, { signal } = {}) {
    const body = { content }
    if (parentId !== undefined && parentId !== null) body.parent_id = parentId
    const data = unwrap(await post(`/posts/${id(postId)}/comments`, body, { auth: true, signal, mockable: true }))
    const comment = mapComment(data)
    if (body.parent_id !== undefined && data && !('parent_id' in data)) comment.parentId = body.parent_id
    return comment
  },
  async update(postId, commentId, { content }, { signal } = {}) {
    const data = unwrap(await put(`/posts/${id(postId)}/comments/${id(commentId)}`, { content }, { auth: true, signal, mockable: true }))
    return mapComment(data)
  },
  async remove(postId, commentId, { signal } = {}) {
    await del(`/posts/${id(postId)}/comments/${id(commentId)}`, { auth: true, signal, mockable: true })
  },
}
