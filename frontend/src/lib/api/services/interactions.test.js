import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../client', () => ({ del: vi.fn(), get: vi.fn(), post: vi.fn(), put: vi.fn() }))
const { del, get, post, put } = await import('../client')
const { reactions } = await import('./reactions')
const { comments } = await import('./comments')
const { shares } = await import('./shares')

beforeEach(() => { del.mockReset(); get.mockReset(); post.mockReset(); put.mockReset() })

describe('reactions service (like | dislike | null)', () => {
  it('PUTs { value: "like" } and maps { my_reaction, like_count } even without dislike_count', async () => {
    put.mockResolvedValue({ data: { my_reaction: 'like', like_count: 3 } })
    expect(await reactions.set(7, 'like')).toEqual({ myReaction: 'like', likeCount: 3, dislikeCount: null })
    expect(put).toHaveBeenCalledWith('/posts/7/reaction', { value: 'like' }, expect.objectContaining({ auth: true, mockable: true }))
  })
  it('PUTs { value: null } to un-like', async () => {
    put.mockResolvedValue({ data: { my_reaction: null, like_count: 2 } })
    expect(await reactions.set(7, null)).toEqual({ myReaction: null, likeCount: 2, dislikeCount: null })
    expect(put).toHaveBeenCalledWith('/posts/7/reaction', { value: null }, expect.any(Object))
  })
  it('PUTs dislike and rejects other values', async () => {
    put.mockResolvedValue({ data: { my_reaction: 'dislike', like_count: 2, dislike_count: 1 } })
    expect(await reactions.set(7, 'dislike')).toEqual({ myReaction: 'dislike', likeCount: 2, dislikeCount: 1 })
    expect(put).toHaveBeenCalledWith('/posts/7/reaction', { value: 'dislike' }, expect.any(Object))
    put.mockClear()
    await expect(reactions.set(7, undefined)).rejects.toThrow(TypeError)
    expect(put).not.toHaveBeenCalled()
  })
})

describe('comments service', () => {
  it('lists with page and limit, public (no auth), mapping parent_id', async () => {
    get.mockResolvedValue({ data: [{ id: 2, post_id: 7, parent_id: 1, content: 'b', author: { id: 'u', display_name: 'An' }, created_at: '2026-12-07T00:00:00Z' }], meta: { page: 1, limit: 50, total: 1 } })
    const result = await comments.list(7, { page: 1, limit: 50 })
    expect(get).toHaveBeenCalledWith('/posts/7/comments', expect.objectContaining({ query: { page: 1, limit: 50 }, mockable: true }))
    expect(get.mock.calls[0][1].auth).toBeUndefined()
    expect(result.data[0]).toMatchObject({ id: 2, parentId: 1 })
    expect(result.meta.total).toBe(1)
  })
  it('POSTs only { content } for a root comment (no parent_id key)', async () => {
    post.mockResolvedValue({ data: { id: 9, post_id: 7, content: 'x', author: { id: 'u', display_name: 'An' }, created_at: 't', edited_at: null } })
    const c = await comments.create(7, { content: 'x', parentId: null })
    expect(post).toHaveBeenCalledWith('/posts/7/comments', { content: 'x' }, expect.objectContaining({ auth: true, mockable: true }))
    expect(c).toMatchObject({ id: 9, parentId: null })
  })
  it('sends parent_id only when given, and keeps the requested parent when the response omits it (BE19)', async () => {
    post.mockResolvedValue({ data: { id: 10, post_id: 7, content: 'r', author: { id: 'u', display_name: 'An' }, created_at: 't', edited_at: null } })
    const c = await comments.create(7, { content: 'r', parentId: 3 })
    expect(post).toHaveBeenCalledWith('/posts/7/comments', { content: 'r', parent_id: 3 }, expect.any(Object))
    expect(c.parentId).toBe(3)
  })
  it('trusts the server parent_id when the response has one', async () => {
    post.mockResolvedValue({ data: { id: 11, post_id: 7, parent_id: 3, content: 'r', author: null, created_at: 't' } })
    expect((await comments.create(7, { content: 'r', parentId: 3 })).parentId).toBe(3)
    post.mockResolvedValue({ data: { id: 12, post_id: 7, parent_id: null, content: 'r', author: null, created_at: 't' } })
    expect((await comments.create(7, { content: 'r', parentId: 3 })).parentId).toBeNull()
  })
  it('updates a comment with auth and maps the edit timestamp and parent', async () => {
    const editedAt = '2026-12-22T10:00:00Z'
    put.mockResolvedValue({ data: { id: 11, post_id: 7, parent_id: 3, content: 'Mới', edited_at: editedAt } })
    expect(await comments.update(7, 11, { content: 'Mới' })).toMatchObject({ id: 11, postId: 7, parentId: 3, content: 'Mới', edited: true, editedAt })
    expect(put).toHaveBeenCalledWith('/posts/7/comments/11', { content: 'Mới' }, expect.objectContaining({ auth: true, mockable: true }))
  })
  it('sends an authenticated DELETE to the BE25 comment endpoint', async () => {
    del.mockResolvedValue({ data: { id: 11, post_id: 7, status: 'DELETED' } })
    await comments.remove(7, 11)
    expect(del).toHaveBeenCalledWith('/posts/7/comments/11', expect.objectContaining({ auth: true, mockable: true }))
  })
})

describe('shares service (BE19)', () => {
  it('POSTs /posts/:id/share with auth and maps { share_count, share_url }', async () => {
    post.mockResolvedValue({ data: { share_count: 5, share_url: 'http://x/posts/7' } })
    expect(await shares.create(7)).toEqual({ shareCount: 5, shareUrl: 'http://x/posts/7' })
    expect(post).toHaveBeenCalledWith('/posts/7/share', undefined, expect.objectContaining({ auth: true, mockable: true }))
  })
})
