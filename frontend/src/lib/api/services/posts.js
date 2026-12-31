import { del, get, post, put } from '../client'
import { mapPostDetail, mapPostPage, toCreatePostBody, unwrap } from '../mappers'

const id = encodeURIComponent

export const posts = {
  // GET /api/posts?page=&limit=  (contract). `type` và `q` là giả định, backend thật sẽ bỏ qua.
  async list({ page, limit, type, q, signal } = {}) {
    return mapPostPage(await get('/posts', { query: { page, limit, type, q }, signal, mockable: true }))
  },
  // GET /api/posts/:id. Bài không tồn tại/bị ẩn/bị xóa: ApiError 404.
  async get(postId, { signal } = {}) {
    return mapPostDetail(unwrap(await get(`/posts/${id(postId)}`, { optionalAuth: true, signal, mockable: true })))
  },
  // POST /api/posts (cần đăng nhập). input: { dishId, title, content?, ingredients[{ingredientId|name, quantity, unit, toTaste, role}], steps[{content}] }
  async create(input, { signal } = {}) {
    return mapPostDetail(unwrap(await post('/posts', toCreatePostBody(input), { auth: true, signal, mockable: true })))
  },
  // PUT /api/posts/:id (BE24 / contract 10.8)
  async update(postId, input, { signal } = {}) {
    return mapPostDetail(unwrap(await put(`/posts/${id(postId)}`, toCreatePostBody(input), { auth: true, signal, mockable: true })))
  },
  // DELETE /api/posts/:id (BE24 / contract 10.8): xóa mềm, trả 204
  async remove(postId, { signal } = {}) {
    await del(`/posts/${id(postId)}`, { auth: true, signal, mockable: true })
  },
}
