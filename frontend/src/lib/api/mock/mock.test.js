import { beforeEach, describe, expect, it } from 'vitest'
import { configureMock, failNext, handleMockRequest, resetMock } from './server'

const alice = { authenticated: true, userId: 'user-alice', displayName: 'Alice' }
const bob = { authenticated: true, userId: 'user-bob', displayName: 'Bob' }
const call = (method, path, extra = {}) => handleMockRequest({ method, path, ...extra })

const validBody = {
  dish_id: 99, title: 'Món thử nghiệm',
  ingredients: [{ name: 'muối', quantity: null, unit: null }, { name: 'đường', quantity: 2, unit: 'muỗng' }],
  steps: [{ content: 'Bước một' }, { content: 'Bước hai' }],
}

beforeEach(() => { resetMock(); configureMock({ latencyMs: 0 }) })

describe('mock server follows the real contract shape', () => {
  it('lists recipe posts newest first as { data, meta } in snake_case, without hidden posts', async () => {
    const { status, body } = await call('GET', '/posts', { query: { limit: 50 } })
    expect(status).toBe(200)
    expect(body.meta).toMatchObject({ page: 1, limit: 50 })
    const dates = body.data.map((p) => p.created_at)
    expect(dates).toEqual([...dates].sort().reverse())
    // Đúng contract GET /api/posts: chỉ có id, title, created_at, dish, author.
    for (const item of body.data) expect(Object.keys(item).sort()).toEqual(['author', 'created_at', 'dish', 'id', 'title'])
    expect(body.data.every((p) => Number.isInteger(p.id) && Number.isInteger(p.dish.id))).toBe(true)
    expect(typeof body.data[0].author.id).toBe('string')
    expect(body.data.some((p) => p.title.includes('đã bị ẩn'))).toBe(false)
    expect(body.data[0]).toHaveProperty('dish.name')
    expect(body.data[0]).toHaveProperty('author.display_name')
    expect(JSON.stringify(body)).not.toMatch(/email/i)
  })

  it('has about 8 recipe posts (one hidden) and 4 review posts', async () => {
    const recipes = await call('GET', '/posts', { query: { limit: 50 } })
    const reviews = await call('GET', '/posts', { query: { type: 'REVIEW', limit: 50 } })
    expect(recipes.body.data).toHaveLength(7)
    expect(reviews.body.data).toHaveLength(4)
    expect(reviews.body.data[0].restaurant).toHaveProperty('name')
  })

  it('returns 404 NOT_FOUND for a hidden post and an unknown post', async () => {
    const hidden = await call('GET', '/posts/8')
    expect(hidden.status).toBe(404)
    expect(hidden.body.error.code).toBe('NOT_FOUND')
    expect((await call('GET', '/posts/999999')).status).toBe(404)
    // Contract: id không phải số nguyên dương -> 400 VALIDATION_ERROR
    expect((await call('GET', '/posts/nope')).status).toBe(400)
  })

  it('rejects bad pagination with VALIDATION_ERROR details', async () => {
    const { status, body } = await call('GET', '/posts', { query: { limit: 51, page: 0 } })
    expect(status).toBe(400)
    expect(body.error.details.map((d) => d.field).sort()).toEqual(['limit', 'page'])
  })

  it('returns 404 for unknown endpoints in the error envelope', async () => {
    const { status, body } = await call('GET', '/nothing')
    expect(status).toBe(404)
    expect(body.error.code).toBe('NOT_FOUND')
  })
})

describe('create post', () => {
  it('requires a session', async () => {
    expect((await call('POST', '/posts', { body: validBody })).status).toBe(401)
  })

  it('validates like api.md with field paths in details', async () => {
    const { status, body } = await call('POST', '/posts', {
      session: alice,
      body: { dish_id: 'x', title: 'ab', ingredients: [{ name: 'x', quantity: -1 }, {}], steps: [{ content: '  ' }] },
    })
    expect(status).toBe(400)
    const fields = body.error.details.map((d) => d.field)
    expect(fields).toEqual(expect.arrayContaining(['dish_id', 'title', 'ingredients[0].quantity', 'ingredients[1].name', 'steps[0].content']))
  })

  it('rejects string ids like the real backend (dish_id must be an integer)', async () => {
    const { status, body } = await call('POST', '/posts', { session: alice, body: { ...validBody, dish_id: '17' } })
    expect(status).toBe(400)
    expect(body.error.details.map((d) => d.field)).toContain('dish_id')
  })

  it('uses the title as content when content is omitted and returns roles on ingredients', async () => {
    const { body } = await call('POST', '/posts', { session: alice, body: validBody })
    expect(body.data.content).toBe(validBody.title)
    expect(body.data.ingredients.every((i) => i.role === 'PRIMARY' || i.role === 'SECONDARY')).toBe(true)
  })

  it('creates a post that shows first in the feed with ordered steps and null quantity kept', async () => {
    const created = await call('POST', '/posts', { session: alice, body: validBody })
    expect(created.status).toBe(201)
    expect(created.body.data.author).toEqual({ id: 'user-alice', display_name: 'Alice' })
    expect(created.body.data.steps.map((s) => s.order)).toEqual([1, 2])
    expect(created.body.data.ingredients[0].quantity).toBeNull()

    const list = await call('GET', '/posts', { query: {} })
    expect(list.body.data[0].id).toBe(created.body.data.id)
    const detail = await call('GET', `/posts/${created.body.data.id}`)
    expect(detail.body.data.ingredients).toHaveLength(2)
  })

  it('keeps drafts out of the feed, visible only to the owner, and publishes valid drafts (contract 10.9)', async () => {
    const partial = await call('POST', '/drafts', { session: alice, body: { data: { title: 'Nháp chưa đủ' } } })
    expect(partial.status).toBe(201)
    const id = partial.body.data.id
    expect(partial.body.data).toMatchObject({ id, type: 'RECIPE', data: { title: 'Nháp chưa đủ' } })
    expect((await call('GET', '/posts', { query: {} })).body.data.some((p) => p.id === id)).toBe(false)
    // Nháp của người khác trả 404, không phải 403 (contract 10.9).
    expect((await call('GET', `/drafts/${id}`, { session: bob })).status).toBe(404)
    expect((await call('PUT', `/drafts/${id}`, { session: bob, body: { data: { title: 'Hack' } } })).status).toBe(404)
    expect((await call('DELETE', `/drafts/${id}`, { session: bob })).status).toBe(404)
    expect((await call('POST', `/drafts/${id}/publish`, { session: bob })).status).toBe(404)
    expect((await call('GET', '/me/drafts', { session: alice })).body.data.map((d) => d.id)).toEqual([id])
    expect((await call('GET', '/me/drafts', { session: bob })).body.data).toEqual([])
    // Đăng nháp thiếu trường -> 400 và giữ nguyên nháp.
    expect((await call('POST', `/drafts/${id}/publish`, { session: alice })).status).toBe(400)
    expect((await call('GET', `/drafts/${id}`, { session: alice })).status).toBe(200)
    // Cập nhật đủ trường rồi đăng -> 201 và bỏ khỏi danh sách nháp.
    const readyData = {
      ...validBody,
      ingredients: [{ name: 'xương bò', quantity: 1, unit: 'kg', role: 'PRIMARY' }],
    }
    expect((await call('PUT', `/drafts/${id}`, { session: alice, body: { data: readyData } })).status).toBe(200)
    const published = await call('POST', `/drafts/${id}/publish`, { session: alice })
    expect(published.status).toBe(201)
    expect(published.body.data.title).toBe(readyData.title)
    expect((await call('GET', '/me/drafts', { session: alice })).body.data).toEqual([])
    expect((await call('GET', `/posts/${published.body.data.id}`)).status).toBe(200)
  })

  it('lets only the author edit via PUT (keeping counts) or soft-delete via DELETE (contract 10.8)', async () => {
    const bodyWithPrimary = {
      ...validBody,
      ingredients: [{ name: 'xương bò', quantity: 1, unit: 'kg', role: 'PRIMARY' }, { name: 'muối', quantity: null, unit: null, role: 'SECONDARY' }],
    }
    const id = (await call('POST', '/posts', { session: alice, body: bodyWithPrimary })).body.data.id
    await call('PUT', `/posts/${id}/reaction`, { session: bob, body: { value: 'like' } })
    await call('POST', `/posts/${id}/comments`, { session: bob, body: { content: 'Ngon quá' } })

    const notOwnerEdit = await call('PUT', `/posts/${id}`, { session: bob, body: { ...bodyWithPrimary, title: 'Hack' } })
    expect(notOwnerEdit.status).toBe(403)
    expect(notOwnerEdit.body.error.code).toBe('NOT_POST_OWNER')
    expect((await call('DELETE', `/posts/${id}`, { session: bob })).status).toBe(403)
    // Không đổi được dish_id khi sửa bài RECIPE.
    const dishChanged = await call('PUT', `/posts/${id}`, { session: alice, body: { ...bodyWithPrimary, dish_id: 101 } })
    expect(dishChanged.status).toBe(400)
    expect(dishChanged.body.error.details[0].field).toBe('dish_id')

    const edited = await call('PUT', `/posts/${id}`, { session: alice, body: { ...bodyWithPrimary, title: 'Tiêu đề mới' } })
    expect(edited.status).toBe(200)
    expect(edited.body.data.title).toBe('Tiêu đề mới')
    expect(edited.body.data.edited_at).toBeTruthy()
    expect(edited.body.data.like_count).toBe(1)
    expect(edited.body.data.comment_count).toBe(1)

    expect((await call('DELETE', `/posts/${id}`, { session: alice })).status).toBe(204)
    expect((await call('GET', `/posts/${id}`)).status).toBe(404)
    expect((await call('GET', '/posts', { query: { limit: 50 } })).body.data.some((p) => p.id === id)).toBe(false)
    expect((await call('PUT', `/posts/${id}/reaction`, { session: bob, body: { value: 'like' } })).status).toBe(404)
  })

  it('rejects editing or deleting a hidden post for its owner with 409 POST_NOT_EDITABLE', async () => {
    const owner = { authenticated: true, userId: '00000000-0000-4000-8000-000000000204', displayName: 'Thảo' }
    const hiddenEdit = await call('PUT', '/posts/8', {
      session: owner,
      body: { dish_id: 101, title: 'Sửa bài ẩn', ingredients: [{ name: 'nước', role: 'PRIMARY' }], steps: [{ content: 'Bước' }] },
    })
    expect(hiddenEdit.status).toBe(409)
    expect(hiddenEdit.body.error.code).toBe('POST_NOT_EDITABLE')
    expect((await call('DELETE', '/posts/8', { session: owner })).status).toBe(409)
    expect((await call('DELETE', '/posts/8', { session: alice })).status).toBe(404)
  })
})

describe('reactions, comments, reports', () => {
  const postId = 1

  it('likes, dislikes and clears one reaction with separate counts', async () => {
    const before = (await call('GET', `/posts/${postId}`, { session: alice })).body.data
    expect(before).toMatchObject({ my_reaction: null })
    expect(before).toHaveProperty('share_count')
    const liked = await call('PUT', `/posts/${postId}/reaction`, { session: alice, body: { value: 'like' } })
    expect(liked.body.data).toEqual({ my_reaction: 'like', like_count: before.like_count + 1, dislike_count: before.dislike_count })
    const again = await call('PUT', `/posts/${postId}/reaction`, { session: alice, body: { value: 'like' } })
    expect(again.body.data.like_count).toBe(before.like_count + 1) // đặt lại đúng giá trị: số đếm không đổi
    expect((await call('GET', `/posts/${postId}`, { session: alice })).body.data).toMatchObject({ my_reaction: 'like', like_count: before.like_count + 1 })
    expect((await call('GET', `/posts/${postId}`)).body.data.my_reaction).toBeNull() // khách
    const cleared = await call('PUT', `/posts/${postId}/reaction`, { session: alice, body: { value: null } })
    expect(cleared.body.data).toEqual({ my_reaction: null, like_count: before.like_count, dislike_count: before.dislike_count })
    const disliked = await call('PUT', `/posts/${postId}/reaction`, { session: alice, body: { value: 'dislike' } })
    expect(disliked.body.data).toEqual({ my_reaction: 'dislike', like_count: before.like_count, dislike_count: before.dislike_count + 1 })
    expect((await call('PUT', `/posts/${postId}/reaction`, { session: alice, body: { value: 'love' } })).status).toBe(400)
    expect((await call('PUT', `/posts/${postId}/reaction`, { body: { value: 'like' } })).status).toBe(401)
    expect((await call('PUT', '/posts/999999/reaction', { session: alice, body: { value: 'like' } })).status).toBe(404)
  })

  it('creates comments with parent_id like contract 8.5 and validates content and parent', async () => {
    const post = (body, session = alice, id = postId) => call('POST', `/posts/${id}/comments`, { session, body })
    expect((await post({ content: '   ' })).status).toBe(400)
    expect((await post({ content: 'x'.repeat(2001) })).status).toBe(400)
    expect((await post({ content: 'x'.repeat(2000) })).status).toBe(201)
    expect((await post({ content: 'Hay quá' }, undefined)).status).toBe(201)
    expect((await call('POST', `/posts/${postId}/comments`, { body: { content: 'x' } })).status).toBe(401)
    const root = (await post({ content: 'Gốc' })).body.data
    expect(root).toMatchObject({ post_id: postId, parent_id: null, author: { display_name: 'Alice' } })
    const reply = (await post({ content: 'Trả lời', parent_id: root.id }, bob)).body.data
    expect(reply.parent_id).toBe(root.id)
    for (const bad of [999999, 'x', 0, -1]) {
      const r = await post({ content: 'x', parent_id: bad })
      expect(r.status).toBe(400)
      expect(r.body.error.details[0].field).toBe('parent_id')
    }
    // Cha thuộc bài khác thì 400.
    expect((await post({ content: 'x', parent_id: 303 })).status).toBe(400)
    const list = (await call('GET', `/posts/${postId}/comments`, { query: { limit: 50 } })).body
    expect(list.data.find((c) => c.id === reply.id)).toMatchObject({ parent_id: root.id })
    expect(list.data.every((c) => 'parent_id' in c)).toBe(true)
    const times = list.data.map((c) => c.created_at)
    expect(times).toEqual([...times].sort())
  })

  it('shares a post: requires login, counts each call, returns the post URL', async () => {
    expect((await call('POST', `/posts/${postId}/share`)).status).toBe(401)
    const first = await call('POST', `/posts/${postId}/share`, { session: alice })
    expect(first.body.data).toMatchObject({ share_count: 1, share_url: expect.stringContaining(`/posts/${postId}`) })
    expect((await call('POST', `/posts/${postId}/share`, { session: bob })).body.data.share_count).toBe(2)
    expect((await call('GET', `/posts/${postId}`)).body.data.share_count).toBe(2)
    expect((await call('POST', '/posts/999999/share', { session: alice })).status).toBe(404)
  })

  it('has a four-level seed thread and no longer has PATCH/DELETE comment routes', async () => {
    const list = (await call('GET', '/posts/1/comments', { query: { limit: 50 } })).body.data
    const parent = Object.fromEntries(list.map((c) => [c.id, c.parent_id]))
    expect([parent[301], parent[305], parent[306], parent[307]]).toEqual([null, 301, 305, 306])
    expect((await call('PATCH', '/comments/301', { session: alice, body: { content: 'x' } })).status).toBe(404)
    expect((await call('DELETE', '/comments/301', { session: alice })).status).toBe(404)
  })

  it('returns 409 for a duplicate report by the same user', async () => {
    const report = { target_type: 'POST', target_id: postId, reason: 'Spam' }
    expect((await call('POST', '/reports', { session: alice, body: report })).status).toBe(201)
    const dup = await call('POST', '/reports', { session: alice, body: report })
    expect(dup.status).toBe(409)
    expect(dup.body.error.code).toBe('REPORT_ALREADY_EXISTS')
    expect((await call('POST', '/reports', { session: bob, body: report })).status).toBe(201)
  })

  it('creates a report in the contract shape and lists it for the admin', async () => {
    const created = await call('POST', '/reports', { session: alice, body: { target_type: 'POST', target_id: postId, reason: 'Spam' } })
    expect(created.status).toBe(201)
    expect(created.body.data).toMatchObject({ target_type: 'POST', target_id: postId, status: 'PENDING' })
    expect(Number.isInteger(created.body.data.id)).toBe(true)
    const list = (await call('GET', '/admin/reports', { session: bob, query: { status: 'PENDING' } })).body.data
    const item = list.find((r) => r.id === created.body.data.id)
    expect(item).toMatchObject({ reporter_id: 'user-alice', resolved_by: null, resolved_at: null, resolution_reason: null })
    expect(item).not.toHaveProperty('excerpt')
    expect(item).not.toHaveProperty('report_count')
  })
})

describe('admin moderation routes (contract 8.3)', () => {
  const admin = { authenticated: true, userId: '99999999-9999-4999-8999-999999999999', displayName: 'Admin' }
  const author = '00000000-0000-4000-8000-000000000204'

  it('requires login, validates status filter and paginates newest first', async () => {
    expect((await call('GET', '/admin/reports', { query: {} })).status).toBe(401)
    expect((await call('GET', '/admin/reports', { session: admin, query: { status: 'HIDDEN' } })).status).toBe(400)
    const all = await call('GET', '/admin/reports', { session: admin, query: { limit: 2 } })
    expect(all.body.meta).toEqual({ page: 1, limit: 2, total: 4 })
    expect(all.body.data).toHaveLength(2)
    const dates = all.body.data.map((r) => r.created_at)
    expect(dates).toEqual([...dates].sort().reverse())
    const dismissed = await call('GET', '/admin/reports', { session: admin, query: { status: 'DISMISSED' } })
    expect(dismissed.body.data.map((r) => r.id)).toEqual([404])
  })

  it('validates the resolution body', async () => {
    const put = (body) => call('PUT', '/admin/reports/403/resolution', { session: admin, body })
    expect((await put({ decision: 'HIDE', reason: 'x' })).status).toBe(400)
    const noReason = await put({ decision: 'RESOLVED', reason: '  ' })
    expect(noReason.status).toBe(400)
    expect(noReason.body.error.details[0].field).toBe('reason')
    expect((await call('PUT', '/admin/reports/403/resolution', { body: { decision: 'RESOLVED', reason: 'x' } })).status).toBe(401)
  })

  it('RESOLVED hides the target and resolves pending reports for it', async () => {
    const done = await call('PUT', '/admin/reports/403/resolution', { session: admin, body: { decision: 'RESOLVED', reason: 'Sai công thức' } })
    expect(done.status).toBe(200)
    expect(done.body.data).toEqual({ id: 403, status: 'RESOLVED' })
    expect((await call('GET', '/posts/7')).status).toBe(404)
    const resolved = (await call('GET', '/admin/reports', { session: admin, query: { status: 'RESOLVED' } })).body.data
    expect(resolved.find((r) => r.id === 403)).toMatchObject({ resolved_by: admin.userId, resolution_reason: 'Sai công thức' })
    expect(resolved.find((r) => r.id === 403).resolved_at).toBeTruthy()
    // Đã xử lý rồi thì 409.
    expect((await call('PUT', '/admin/reports/403/resolution', { session: admin, body: { decision: 'RESOLVED', reason: 'lại' } })).status).toBe(409)
  })

  it('DISMISSED keeps the content visible', async () => {
    const done = await call('PUT', '/admin/reports/403/resolution', { session: admin, body: { decision: 'DISMISSED', reason: 'Không vi phạm' } })
    expect(done.body.data).toEqual({ id: 403, status: 'DISMISSED' })
    expect((await call('GET', '/posts/7')).status).toBe(200)
    expect((await call('GET', '/admin/reports', { session: admin, query: { status: 'PENDING' } })).body.data.map((r) => r.id)).toEqual([402])
  })

  it('returns 404 for an unknown report id and 400 for a non-integer id', async () => {
    expect((await call('PUT', '/admin/reports/9999/resolution', { session: admin, body: { decision: 'DISMISSED', reason: 'x' } })).status).toBe(404)
    expect((await call('PUT', '/admin/reports/abc/resolution', { session: admin, body: { decision: 'DISMISSED', reason: 'x' } })).status).toBe(400)
  })

  it('locks and unlocks an account, rejecting bad input, self-lock and unknown accounts', async () => {
    const put = (id, body, session = admin) => call('PUT', `/admin/users/${id}/status`, { session, body })
    expect((await put(author, { status: 'LOCKED', reason: 'Vi phạm' })).body.data).toEqual({ id: author, status: 'LOCKED' })
    expect((await put(author, { status: 'ACTIVE', reason: 'Khiếu nại đúng' })).body.data).toEqual({ id: author, status: 'ACTIVE' })
    expect((await put(author, { status: 'BANNED', reason: 'x' })).status).toBe(400)
    expect((await put(author, { status: 'LOCKED', reason: '' })).status).toBe(400)
    expect((await put('not-a-uuid', { status: 'LOCKED', reason: 'x' })).status).toBe(400)
    expect((await put(admin.userId, { status: 'LOCKED', reason: 'x' })).status).toBe(400)
    expect((await put('00000000-0000-4000-8000-000000000999', { status: 'LOCKED', reason: 'x' })).status).toBe(404)
    expect((await call('PUT', `/admin/users/${author}/status`, { body: { status: 'LOCKED', reason: 'x' } })).status).toBe(401)
  })

  it('no longer has the old hide-content route', async () => {
    expect((await call('POST', '/admin/content/posts/7/hide', { session: admin, body: { reason: 'x' } })).status).toBe(404)
  })
})

describe('recipes and failure simulation', () => {
  it('lists recipes per dish, empty for a dish without recipes, 404 for unknown dish', async () => {
    const pho = await call('GET', '/dishes/101/recipes')
    expect(pho.body.data).toHaveLength(2)
    const bunThit = await call('GET', '/dishes/105/recipes')
    expect(bunThit).toMatchObject({ status: 200, body: { data: [] } })
    expect((await call('GET', '/dishes/999/recipes')).status).toBe(404)
    expect((await call('GET', '/dishes/unknown/recipes')).status).toBe(400)
  })

  it('flags an incomplete recipe', async () => {
    const r = await call('GET', '/recipes/505')
    expect(r.body.data).toMatchObject({ incomplete: true, steps: [] })
  })

  it.each([400, 401, 403, 404, 409, 500])('failNext(%i) returns that error once', async (status) => {
    failNext(status)
    const r = await call('GET', '/posts')
    expect(r.status).toBe(status)
    expect(r.body.error).toHaveProperty('code')
    expect((await call('GET', '/posts')).status).toBe(200)
  })

  it('returns data that callers cannot use to mutate stored state', async () => {
    const first = await call('GET', '/posts/1')
    first.body.data.title = 'bị sửa'
    expect((await call('GET', '/posts/1')).body.data.title).not.toBe('bị sửa')
  })
})

describe('profile and allergies routes (contract 8.1)', () => {
  const put = (path, body, session = alice) => call('PUT', path, { session, body })
  const profile = { display_name: 'Minh', avatar_url: null, dietary_notes: 'Ít cay' }

  it('requires login except for the allergy group list', async () => {
    for (const path of ['/me/profile', '/me/allergies']) {
      expect((await call('GET', path)).status).toBe(401)
      expect((await call('PUT', path, { body: {} })).status).toBe(401)
    }
    const groups = await call('GET', '/allergy-groups')
    expect(groups.status).toBe(200)
    expect(groups.body.data.length).toBeGreaterThan(3)
    expect(groups.body.data[0]).toEqual(expect.objectContaining({ id: expect.any(Number), slug: expect.any(String), name: expect.stringContaining('dữ liệu giả') }))
  })

  it('saves a profile and reads it back per user, ignoring user_id', async () => {
    expect((await call('GET', '/me/profile', { session: alice })).body.data).toEqual({ display_name: 'Alice', avatar_url: null, dietary_notes: null })
    const saved = await put('/me/profile', { ...profile, display_name: '  Minh ', user_id: 'x' })
    expect(saved.body.data).toEqual(profile)
    expect((await call('GET', '/me/profile', { session: alice })).body.data).toEqual(profile)
    expect((await call('GET', '/me/profile', { session: bob })).body.data.display_name).toBe('Bob')
  })

  it('requires all three profile fields and validates each', async () => {
    const bad = async (body, field) => {
      const r = await put('/me/profile', body)
      expect(r.status).toBe(400)
      expect(r.body.error.details.map((d) => d.field)).toContain(field)
    }
    await bad({ display_name: 'A', avatar_url: null }, 'dietary_notes')
    await bad({ display_name: 'A', dietary_notes: null }, 'avatar_url')
    await bad({ avatar_url: null, dietary_notes: null }, 'display_name')
    await bad({ ...profile, display_name: '  ' }, 'display_name')
    await bad({ ...profile, avatar_url: 'ftp://x.test/a.png' }, 'avatar_url')
    await bad({ ...profile, dietary_notes: 'x'.repeat(2001) }, 'dietary_notes')
    await bad({ ...profile, dietary_notes: '   ' }, 'dietary_notes')
    await bad({ ...profile, vai_tro: 'ADMIN' }, 'vai_tro')
    expect((await put('/me/profile', { ...profile, dietary_notes: 'x'.repeat(2000), avatar_url: 'https://x.test/a.png' })).status).toBe(200)
  })

  it('replaces allergies as a whole and returns ids ascending', async () => {
    expect((await call('GET', '/me/allergies', { session: alice })).body.data).toEqual({ allergy_group_ids: [], ingredient_restrictions: [] })
    const saved = await put('/me/allergies', {
      allergy_group_ids: [3, 1],
      ingredient_restrictions: [{ ingredient_id: 210, type: 'AVOID' }, { ingredient_id: 100, type: 'ALLERGY' }],
    })
    expect(saved.body.data).toEqual({
      allergy_group_ids: [1, 3],
      ingredient_restrictions: [{ ingredient_id: 100, type: 'ALLERGY' }, { ingredient_id: 210, type: 'AVOID' }],
    })
    expect((await put('/me/allergies', { allergy_group_ids: [], ingredient_restrictions: [] })).body.data)
      .toEqual({ allergy_group_ids: [], ingredient_restrictions: [] })
  })

  it('rejects missing arrays, duplicates, unknown groups, bad types and extra fields', async () => {
    const cases = [
      [{ allergy_group_ids: [1] }, 'ingredient_restrictions'],
      [{ ingredient_restrictions: [] }, 'allergy_group_ids'],
      [{ allergy_group_ids: [1, 1], ingredient_restrictions: [] }, 'allergy_group_ids'],
      [{ allergy_group_ids: [999], ingredient_restrictions: [] }, 'allergy_group_ids'],
      [{ allergy_group_ids: [], ingredient_restrictions: [{ ingredient_id: 1, type: 'ALLERGY' }, { ingredient_id: 1, type: 'AVOID' }] }, 'ingredient_restrictions'],
      [{ allergy_group_ids: [], ingredient_restrictions: [{ ingredient_id: 1, type: 'MAYBE' }] }, 'ingredient_restrictions'],
      [{ allergy_group_ids: [], ingredient_restrictions: [], extra: 1 }, 'extra'],
    ]
    for (const [body, field] of cases) {
      const r = await put('/me/allergies', body)
      expect(r.status).toBe(400)
      expect(r.body.error.details.map((d) => d.field)).toContain(field)
    }
  })
})

describe('GET /ingredients (contract 7.2)', () => {
  it('searches by prefix, ignoring case and diacritics, and honors limit', async () => {
    const r = await call('GET', '/ingredients', { query: { search: 'XUONG' } })
    expect(r.status).toBe(200)
    expect(r.body.data.map((i) => i.name)).toEqual(['Xương bò'])
    expect(r.body.data[0]).toEqual({ id: expect.any(Number), name: 'Xương bò', is_basic_pantry: false })
    const many = await call('GET', '/ingredients', { query: { search: 'h', limit: 1 } })
    expect(many.body.data).toHaveLength(1)
    expect((await call('GET', '/ingredients', { query: { search: 'zzz' } })).body).toEqual({ data: [] })
  })
  it('validates search and limit like the backend and needs no login', async () => {
    expect((await call('GET', '/ingredients', { query: {} })).status).toBe(400)
    expect((await call('GET', '/ingredients', { query: { search: 'x'.repeat(51) } })).status).toBe(400)
    expect((await call('GET', '/ingredients', { query: { search: 'a', limit: 21 } })).status).toBe(400)
    expect((await call('GET', '/ingredients', { query: { search: 'a', limit: 0 } })).status).toBe(400)
  })
})
