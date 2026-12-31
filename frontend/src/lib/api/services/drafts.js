import { del, get, post, put } from '../client'
import { mapDraft, mapDraftPage, mapPostDetail, toDraftBody, unwrap } from '../mappers'

const id = encodeURIComponent

// Contract 10.9 (BE24): bản nháp bài công thức (RECIPE). Chỉ tác giả xem, sửa, xóa và đăng được.
export const drafts = {
  // GET /api/me/drafts?page=&limit=
  async list({ page, limit, signal } = {}) {
    return mapDraftPage(await get('/me/drafts', { query: { page, limit }, auth: true, signal, mockable: true }))
  },
  // GET /api/drafts/:id (nháp của người khác hoặc không tồn tại trả 404)
  async get(draftId, { signal } = {}) {
    return mapDraft(unwrap(await get(`/drafts/${id(draftId)}`, { auth: true, signal, mockable: true })))
  },
  // POST /api/drafts — body { data: { ... } }
  async create(input, { signal } = {}) {
    return mapDraft(unwrap(await post('/drafts', toDraftBody(input), { auth: true, signal, mockable: true })))
  },
  // PUT /api/drafts/:id — body { data: { ... } }
  async update(draftId, input, { signal } = {}) {
    return mapDraft(unwrap(await put(`/drafts/${id(draftId)}`, toDraftBody(input), { auth: true, signal, mockable: true })))
  },
  // DELETE /api/drafts/:id — xóa mềm, trả 204
  async remove(draftId, { signal } = {}) {
    await del(`/drafts/${id(draftId)}`, { auth: true, signal, mockable: true })
  },
  // POST /api/drafts/:id/publish — không body; validate đầy đủ, 201 như POST /api/posts
  async publish(draftId, { signal } = {}) {
    return mapPostDetail(unwrap(await post(`/drafts/${id(draftId)}/publish`, undefined, { auth: true, signal, mockable: true })))
  },
}
