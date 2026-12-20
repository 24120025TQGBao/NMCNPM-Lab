// Bộ giả lập backend trong bộ nhớ. CHỈ được nạp bằng import() động từ client.js khi
// import.meta.env.DEV và VITE_USE_MOCK === 'true'. Trả { status, body } đúng hình dạng contract thật
// ({ data, meta } | { error: { code, message, details } }, snake_case) và đi qua cùng đường chuẩn hóa lỗi
// như phản hồi thật. Dữ liệu mất khi tải lại trang.
import { ALLERGY_GROUPS, CATEGORIES, COMMENTS, DISHES, INGREDIENTS, POSTS, RECIPES, REACTIONS, REPORTS } from './seed'

const options = { latencyMs: 300 }
let state = freshState()
let failNextStatus = null

function freshState() {
  return {
    posts: structuredClone(POSTS),
    drafts: [],
    comments: structuredClone(COMMENTS),
    reports: structuredClone(REPORTS),
    reactions: structuredClone(REACTIONS),
    shares: {}, // postId -> số lượt chia sẻ
    reportedBy: new Set(), // `${userId}|${targetType}|${targetId}` để trả 409 khi báo cáo trùng
    profiles: {}, // userId -> { display_name, avatar_url, dietary_notes }
    allergies: {}, // userId -> { allergy_group_ids, ingredient_restrictions }
    userStatus: {}, // userId -> 'LOCKED' | 'ACTIVE' (mặc định ACTIVE)
    nextId: 1000,
  }
}

// ----- Điều khiển cho dev/test -----
export function resetMock() { state = freshState(); failNextStatus = null }
export function configureMock(next) { Object.assign(options, next) }
// Lần gọi mock kế tiếp trả lỗi với mã này (400, 401, 403, 404, 409, 500).
export function failNext(status) { failNextStatus = status }

if (typeof window !== 'undefined') {
  // Dùng trong console: __citrusMock.failNext(500)
  window.__citrusMock = { failNext, reset: resetMock, configure: configureMock }
}

// ----- Helper phản hồi -----
const ok = (data, meta) => ({ status: 200, body: meta ? { data, meta } : { data } })
const created = (data) => ({ status: 201, body: { data } })
const noContent = () => ({ status: 204, body: null })
const fail = (status, code, message, details) => ({
  status,
  body: { error: { code, message, ...(details ? { details } : {}) } },
})
const invalid = (field, message) => fail(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ field, message }])
const invalidAll = (details) => fail(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', details)
const notFound = (what = 'Không tìm thấy tài nguyên') => fail(404, 'NOT_FOUND', what)
const unauthorized = () => fail(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập để thực hiện thao tác này')
const forbidden = () => fail(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này')

const FAILURES = {
  400: () => fail(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ (giả lập)'),
  401: unauthorized,
  403: forbidden,
  404: () => notFound(),
  409: () => fail(409, 'CONFLICT', 'Xung đột dữ liệu (giả lập)'),
  413: () => fail(413, 'PAYLOAD_TOO_LARGE', 'Dữ liệu vượt quá dung lượng cho phép (giả lập)'),
  500: () => fail(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống'),
}

const clone = (v) => structuredClone(v)
const foldVietnamese = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const REPORT_STATUSES = ['PENDING', 'RESOLVED', 'DISMISSED']
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const nowIso = () => new Date().toISOString()
const newId = () => state.nextId++ // id số nguyên như backend thật
const isPositiveInt = (v) => Number.isSafeInteger(v) && v > 0
const blank = (v) => typeof v !== 'string' || v.trim() === ''

function delay(ms, signal) {
  if (!ms) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }, { once: true })
  })
}

// ----- Phân trang (cùng luật với api.md: page >= 1, 1 <= limit <= 50, mặc định 1 và 20) -----
function pageParams(query) {
  const page = query?.page === undefined ? 1 : Number(query.page)
  const limit = query?.limit === undefined ? 20 : Number(query.limit)
  const details = []
  if (!Number.isInteger(page) || page < 1) details.push({ field: 'page', message: 'Số trang page phải là số nguyên từ 1 đến 1000000' })
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) details.push({ field: 'limit', message: 'Giới hạn limit phải là số nguyên từ 1 đến 50' })
  return details.length ? { error: invalidAll(details) } : { page, limit }
}

function paginate(items, query, mapItem) {
  const p = pageParams(query)
  if (p.error) return p.error
  const start = (p.page - 1) * p.limit
  return ok(items.slice(start, start + p.limit).map(mapItem), { page: p.page, limit: p.limit, total: items.length })
}

// ----- Dựng đối tượng trả về -----
const dishRef = (dishId) => {
  const dish = DISHES.find((d) => d.id === dishId)
  return { id: dishId, name: dish?.name ?? 'Món ăn' }
}

function reactionCounts(postId, userId) {
  const map = state.reactions[postId] ?? {}
  return {
    like_count: Object.values(map).filter((v) => v === 'like').length,
    dislike_count: Object.values(map).filter((v) => v === 'dislike').length,
    my_reaction: userId ? (map[userId] ?? null) : null,
  }
}

const visibleComments = (postId) => state.comments.filter((c) => c.post_id === postId && !c.hidden)

function postSummary(post, userId) {
  const out = {
    id: post.id,
    type: post.type,
    title: post.title,
    content: post.content,
    created_at: post.created_at,
    edited_at: post.edited_at ?? null,
    status: post.status ?? 'PUBLISHED',
    dish: dishRef(post.dish_id),
    author: post.author,
    ingredient_count: post.ingredients.length,
    step_count: post.steps.length,
    comment_count: visibleComments(post.id).length,
    share_count: state.shares[post.id] ?? 0,
    like_count: reactionCounts(post.id, userId).like_count,
    dislike_count: reactionCounts(post.id, userId).dislike_count,
    my_reaction: userId ? reactionCounts(post.id, userId).my_reaction : null,
  }
  if (post.restaurant) out.restaurant = post.restaurant
  return out
}

// Đúng contract GET /api/posts: chỉ id, title, created_at, dish, author (không content, không số lượng).
function contractListItem(post) {
  return { id: post.id, title: post.title, created_at: post.created_at, dish: dishRef(post.dish_id), author: post.author }
}

function postDetail(post, userId) {
  return { ...postSummary(post, userId), ingredients: post.ingredients, steps: post.steps }
}

function commentOut(c) {
  return { id: c.id, post_id: c.post_id, parent_id: c.parent_id ?? null, author: c.author, content: c.content, created_at: c.created_at, edited_at: c.edited_at }
}

// Bài người dùng thấy được: đã đăng, chưa bị ẩn và chưa bị xóa mềm.
function findVisiblePost(id) {
  const post = state.posts.find((p) => p.id === id)
  if (!post || post.hidden || post.deleted || post.status === 'DRAFT') return null
  return post
}

function draftOut(draft) {
  return { id: draft.id, type: draft.type, data: clone(draft.data), updated_at: draft.updated_at }
}

function findOwnedDraft(id, userId) {
  return state.drafts.find((d) => d.id === id && !d.deleted && d.author_id === userId) ?? null
}

function validateDraftBody(body) {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    return [{ field: 'data', message: 'Dữ liệu bản nháp phải là một đối tượng' }]
  }
  if (body.data.type !== undefined && body.data.type !== 'RECIPE') {
    return [{ field: 'data.type', message: 'Chỉ hỗ trợ lưu nháp bài công thức (RECIPE)' }]
  }
  return []
}

// ----- Hồ sơ và dị ứng (contract 8.1; kiểm tra giống backend/src/schemas/profile.schema.js) -----
const profileOf = (userId, session) => (state.profiles[userId] ??= {
  display_name: session?.displayName || 'Thành viên', avatar_url: null, dietary_notes: null,
})
const allergiesOf = (userId) => (state.allergies[userId] ??= { allergy_group_ids: [], ingredient_restrictions: [] })
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const sameIds = (ids) => new Set(ids).size === ids.length
const isHttpUrl = (v) => {
  try {
    const url = new URL(v)
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname)
  } catch { return false }
}
function unknownFields(body, allowed) {
  return Object.keys(body).filter((key) => key !== 'user_id' && !allowed.includes(key))
}

function validateProfileBody(body) {
  if (!isPlainObject(body)) return [{ field: 'body', message: 'Body phải là một đối tượng' }]
  const details = unknownFields(body, ['display_name', 'avatar_url', 'dietary_notes']).map((field) => ({ field, message: 'Có trường ngoài cấu trúc hồ sơ' }))
  if (blank(body.display_name)) details.push({ field: 'display_name', message: 'Tên hiển thị không được để trống' })
  if (body.avatar_url === undefined) details.push({ field: 'avatar_url', message: 'Cần gửi avatar_url (null để xóa)' })
  else if (body.avatar_url !== null && (typeof body.avatar_url !== 'string' || !isHttpUrl(body.avatar_url.trim()))) {
    details.push({ field: 'avatar_url', message: 'Đường dẫn ảnh phải dùng HTTP hoặc HTTPS' })
  }
  if (body.dietary_notes === undefined) details.push({ field: 'dietary_notes', message: 'Cần gửi dietary_notes (null để xóa)' })
  else if (body.dietary_notes !== null) {
    if (blank(body.dietary_notes)) details.push({ field: 'dietary_notes', message: 'Ghi chú ăn uống không được để trống' })
    else if ([...body.dietary_notes.trim()].length > 2000) details.push({ field: 'dietary_notes', message: 'Ghi chú ăn uống tối đa 2000 ký tự' })
  }
  return details
}

function validateAllergiesBody(body) {
  if (!isPlainObject(body)) return [{ field: 'body', message: 'Body phải là một đối tượng' }]
  const details = unknownFields(body, ['allergy_group_ids', 'ingredient_restrictions']).map((field) => ({ field, message: 'Có trường ngoài cấu trúc dị ứng' }))
  const groups = body.allergy_group_ids
  if (!Array.isArray(groups) || !groups.every(isPositiveInt)) details.push({ field: 'allergy_group_ids', message: 'Phải là mảng mã nguyên dương (gửi [] để xóa)' })
  else if (!sameIds(groups)) details.push({ field: 'allergy_group_ids', message: 'Danh sách không được chứa mã trùng lặp' })
  else if (groups.some((id) => !ALLERGY_GROUPS.some((g) => g.id === id))) details.push({ field: 'allergy_group_ids', message: 'Có nhóm dị ứng không tồn tại' })
  const rows = body.ingredient_restrictions
  if (!Array.isArray(rows) || !rows.every((r) => isPlainObject(r) && isPositiveInt(r.ingredient_id) && (r.type === 'ALLERGY' || r.type === 'AVOID'))) {
    details.push({ field: 'ingredient_restrictions', message: 'Mỗi phần tử cần ingredient_id nguyên dương và type ALLERGY hoặc AVOID (gửi [] để xóa)' })
  } else if (!sameIds(rows.map((r) => r.ingredient_id))) {
    details.push({ field: 'ingredient_restrictions', message: 'Danh sách không được chứa mã trùng lặp' })
  }
  return details
}

// ----- Kiểm tra dữ liệu bài đăng (theo bảng Validation trong api.md) -----
function validatePost(body) {
  const details = []
  const bad = (field, message) => details.push({ field, message })
  if (!isPositiveInt(body?.dish_id)) bad('dish_id', 'Mã món ăn (dish_id) phải là số nguyên dương')
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (title.length < 3 || title.length > 150) bad('title', 'Tiêu đề bài viết phải có từ 3 đến 150 ký tự')
  if (body?.content != null && (typeof body.content !== 'string' || body.content.length > 2000)) bad('content', 'Nội dung bài viết không được vượt quá 2000 ký tự')
  const ingredients = body?.ingredients
  if (!Array.isArray(ingredients) || ingredients.length < 1) bad('ingredients', 'Bài viết phải có ít nhất 1 nguyên liệu')
  else if (ingredients.length > 50) bad('ingredients', 'Bài viết không được có quá 50 nguyên liệu')
  else {
    ingredients.forEach((item, i) => {
      if (item?.ingredient_id != null && !isPositiveInt(item.ingredient_id)) bad(`ingredients[${i}].ingredient_id`, 'Mã nguyên liệu phải là số nguyên dương')
      if (blank(item?.name) && item?.ingredient_id == null) bad(`ingredients[${i}].name`, 'Nguyên liệu phải có ít nhất một trong hai: ingredient_id hoặc name')
      if (item?.quantity != null && !(typeof item.quantity === 'number' && item.quantity > 0)) bad(`ingredients[${i}].quantity`, 'Định lượng phải là số lớn hơn 0')
      if (item?.unit != null && (typeof item.unit !== 'string' || item.unit.length < 1 || item.unit.length > 30)) bad(`ingredients[${i}].unit`, 'Đơn vị phải có từ 1 đến 30 ký tự')
    })
  }
  const steps = body?.steps
  if (!Array.isArray(steps) || steps.length < 1) bad('steps', 'Bài viết phải có ít nhất 1 bước thực hiện')
  else if (steps.length > 50) bad('steps', 'Bài viết không được có quá 50 bước thực hiện')
  else {
    steps.forEach((step, i) => {
      if (blank(step?.content)) bad(`steps[${i}].content`, 'Nội dung bước nấu không được để trống')
      else if (step.content.length > 1000) bad(`steps[${i}].content`, 'Nội dung bước nấu không được vượt quá 1000 ký tự')
    })
  }
  return details
}

function postFields(body) {
  return {
    title: body.title.trim(),
    content: typeof body.content === 'string' && body.content.trim() ? body.content.trim() : body.title.trim(),
    dish_id: body.dish_id,
    status: body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
    ingredients: body.ingredients.map((i) => ({
      ingredient_id: i.ingredient_id ?? newId(), name: (i.name ?? '').trim(), quantity: i.quantity ?? null, unit: i.unit ?? null,
      role: i.role === 'PRIMARY' ? 'PRIMARY' : 'SECONDARY',
    })),
    steps: body.steps.map((s, idx) => ({ order: idx + 1, content: s.content.trim() })),
  }
}

// ----- Bảng route -----
// Mỗi route: [method, mẫu đường dẫn, handler(ctx)]. ctx: { params, query, body, session, userId }.
const normalizeSearch = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim()
const recipeSummary = (r) => ({ id: r.id, dish_id: r.dish_id, name: r.name, servings: r.servings, prep_time_minutes: r.prep_time_minutes, ingredient_count: r.ingredients.length, incomplete: r.incomplete })
const dishSummary = (d) => ({ id: d.id, name: d.name, description: d.description, image_url: d.image_url })
const routes = [
  ['GET', '/dishes/categories', () => ok(clone(CATEGORIES))],
  ['GET', '/dishes', ({ query }) => {
    if (typeof (query.search ?? '') !== 'string' || (query.search ?? '').trim().length > 100) return invalid('search', 'Từ khóa tối đa 100 ký tự')
    if (query.category && !/^[A-Z0-9_]{1,100}$/.test(query.category)) return invalid('category', 'Loại món không hợp lệ')
    if (query.flavor && !['MAN', 'CAY', 'NGOT', 'CHUA', 'THANH'].includes(query.flavor)) return invalid('flavor', 'Khẩu vị không hợp lệ')
    const maxTime = query.max_cook_time === undefined ? null : Number(query.max_cook_time)
    if (maxTime !== null && (!Number.isInteger(maxTime) || maxTime < 1 || maxTime > 1440)) return invalid('max_cook_time', 'Thời gian không hợp lệ')
    const search = normalizeSearch(query.search ?? '')
    const items = DISHES.filter((dish) => normalizeSearch(dish.name).includes(search))
      .filter((dish) => !query.category || dish.category === query.category)
      .filter((dish) => !query.flavor || dish.flavor === query.flavor)
      .filter((dish) => maxTime === null || RECIPES.some((r) => r.dish_id === dish.id && r.prep_time_minutes !== null && r.prep_time_minutes <= maxTime))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.id - b.id)
    return paginate(items, query, dishSummary)
  }],
  ['GET', '/dishes/:id', ({ params }) => {
    const dish = DISHES.find((d) => d.id === params.id)
    return dish ? ok({ ...dishSummary(dish), recipes: RECIPES.filter((r) => r.dish_id === dish.id).map(recipeSummary) }) : notFound('Không tìm thấy món ăn')
  }],
  ['GET', '/dishes/:id/recipes', ({ params, query }) => {
    if (!DISHES.some((d) => d.id === params.id)) return notFound('Không tìm thấy món ăn')
    const items = RECIPES.filter((r) => r.dish_id === params.id)
    return paginate(items, query, recipeSummary)
  }],
  ['GET', '/recipes/:id', ({ params }) => {
    const recipe = RECIPES.find((r) => r.id === params.id)
    return recipe ? ok(clone(recipe)) : notFound('Không tìm thấy công thức')
  }],

  ['GET', '/posts', ({ query, userId }) => {
    const type = query?.type ?? 'RECIPE'
    const q = (query?.q ?? '').trim().toLowerCase()
    const items = state.posts
      .filter((p) => !p.hidden && !p.deleted && (p.status ?? 'PUBLISHED') === 'PUBLISHED' && p.type === type)
      .filter((p) => !q || p.title.toLowerCase().includes(q) || dishRef(p.dish_id).name.toLowerCase().includes(q))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
    return paginate(items, query, (p) => (p.type === 'RECIPE' ? contractListItem(p) : postSummary(p, userId)))
  }],
  ['GET', '/posts/:id', ({ params, userId }) => {
    const post = findVisiblePost(params.id)
    return post ? ok(postDetail(post, userId)) : notFound('Không tìm thấy bài viết')
  }],
  ['POST', '/posts', ({ body, session, userId }) => {
    if (!session) return unauthorized()
    const details = validatePost(body)
    if (details.length) return invalidAll(details)
    const post = {
      id: newId(), type: 'RECIPE', created_at: nowIso(), edited_at: null,
      author: { id: userId, display_name: session.displayName || 'Bạn' },
      ...postFields(body),
    }
    state.posts.push(post)
    return created(postDetail(post, userId))
  }],
  // BE24 / contract 10.8: PUT /api/posts/:id (sửa bài, giữ nguyên cảm xúc/bình luận, không đổi dish_id).
  ['PUT', '/posts/:id', ({ params, body, session, userId }) => {
    if (!session) return unauthorized()
    const post = state.posts.find((p) => p.id === params.id)
    if (!post || post.deleted || post.status === 'DRAFT') return notFound('Không tìm thấy bài viết')
    if (post.hidden) {
      return post.author.id === userId
        ? fail(409, 'POST_NOT_EDITABLE', 'Bài viết đang bị ẩn, không thể chỉnh sửa')
        : notFound('Không tìm thấy bài viết')
    }
    if (post.author.id !== userId) return fail(403, 'NOT_POST_OWNER', 'Bạn không phải tác giả bài viết này')
    const details = validatePost(body)
    if (details.length) return invalidAll(details)
    if (!body.ingredients.some((i) => i.role === 'PRIMARY')) {
      return invalid('ingredients', 'Công thức phải có ít nhất một nguyên liệu chính')
    }
    if (body.dish_id !== post.dish_id) {
      return invalid('dish_id', 'Không thể đổi món ăn khi sửa bài công thức')
    }
    Object.assign(post, postFields(body), { edited_at: nowIso() })
    return ok(postDetail(post, userId))
  }],
  // BE24 / contract 10.8: DELETE /api/posts/:id (xóa mềm, trả 204).
  ['DELETE', '/posts/:id', ({ params, session, userId }) => {
    if (!session) return unauthorized()
    const post = state.posts.find((p) => p.id === params.id)
    if (!post || post.deleted || post.status === 'DRAFT') return notFound('Không tìm thấy bài viết')
    if (post.hidden) {
      return post.author.id === userId
        ? fail(409, 'POST_NOT_EDITABLE', 'Bài viết đang bị ẩn, không thể xóa')
        : notFound('Không tìm thấy bài viết')
    }
    if (post.author.id !== userId) return fail(403, 'NOT_POST_OWNER', 'Bạn không phải tác giả bài viết này')
    post.deleted = true
    return noContent()
  }],
  // BE24 / contract 10.9: bản nháp RECIPE.
  ['GET', '/me/drafts', ({ query, session, userId }) => {
    if (!session) return unauthorized()
    const items = state.drafts
      .filter((d) => !d.deleted && d.author_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id)
    return paginate(items, query, draftOut)
  }],
  ['POST', '/drafts', ({ body, session, userId }) => {
    if (!session) return unauthorized()
    const details = validateDraftBody(body)
    if (details.length) return invalidAll(details)
    const draft = { id: newId(), type: 'RECIPE', author_id: userId, data: clone(body.data), updated_at: nowIso(), deleted: false }
    state.drafts.push(draft)
    return created(draftOut(draft))
  }],
  ['GET', '/drafts/:id', ({ params, session, userId }) => {
    if (!session) return unauthorized()
    const draft = findOwnedDraft(params.id, userId)
    return draft ? ok(draftOut(draft)) : notFound('Không tìm thấy bản nháp')
  }],
  ['PUT', '/drafts/:id', ({ params, body, session, userId }) => {
    if (!session) return unauthorized()
    const draft = findOwnedDraft(params.id, userId)
    if (!draft) return notFound('Không tìm thấy bản nháp')
    const details = validateDraftBody(body)
    if (details.length) return invalidAll(details)
    draft.data = clone(body.data)
    draft.updated_at = nowIso()
    return ok(draftOut(draft))
  }],
  ['DELETE', '/drafts/:id', ({ params, session, userId }) => {
    if (!session) return unauthorized()
    const draft = findOwnedDraft(params.id, userId)
    if (!draft) return notFound('Không tìm thấy bản nháp')
    draft.deleted = true
    return noContent()
  }],
  ['POST', '/drafts/:id/publish', ({ params, session, userId }) => {
    if (!session) return unauthorized()
    const draft = findOwnedDraft(params.id, userId)
    if (!draft) return notFound('Không tìm thấy bản nháp')
    const details = validatePost(draft.data)
    if (details.length) return invalidAll(details)
    if (!draft.data.ingredients.some((i) => i.role === 'PRIMARY')) {
      return invalid('ingredients', 'Công thức phải có ít nhất một nguyên liệu chính')
    }
    const post = {
      id: newId(), type: 'RECIPE', created_at: nowIso(), edited_at: null,
      author: { id: userId, display_name: session.displayName || 'Bạn' },
      ...postFields(draft.data),
      status: 'PUBLISHED',
    }
    state.posts.push(post)
    draft.deleted = true
    return created(postDetail(post, userId))
  }],

  ['GET', '/me/profile', ({ session, userId }) => {
    if (!session) return unauthorized()
    return ok(clone(profileOf(userId, session)))
  }],
  ['PUT', '/me/profile', ({ body, session, userId }) => {
    if (!session) return unauthorized()
    const details = validateProfileBody(body)
    if (details.length) return invalidAll(details)
    const saved = {
      display_name: body.display_name.trim(),
      avatar_url: body.avatar_url === null ? null : body.avatar_url.trim(),
      dietary_notes: body.dietary_notes === null ? null : body.dietary_notes.trim(),
    }
    state.profiles[userId] = saved
    return ok(clone(saved))
  }],
  ['GET', '/me/allergies', ({ session, userId }) => {
    if (!session) return unauthorized()
    return ok(clone(allergiesOf(userId)))
  }],
  ['PUT', '/me/allergies', ({ body, session, userId }) => {
    if (!session) return unauthorized()
    const details = validateAllergiesBody(body)
    if (details.length) return invalidAll(details)
    const saved = {
      allergy_group_ids: [...body.allergy_group_ids].sort((a, b) => a - b),
      ingredient_restrictions: body.ingredient_restrictions
        .map(({ ingredient_id, type }) => ({ ingredient_id, type }))
        .sort((a, b) => a.ingredient_id - b.ingredient_id),
    }
    state.allergies[userId] = saved
    return ok(clone(saved))
  }],
  // Công khai. Tìm theo tiền tố, không phân biệt hoa thường và dấu (như contract 7.2). Dữ liệu giả.
  ['GET', '/ingredients', ({ query }) => {
    const search = typeof query?.search === 'string' ? query.search.trim() : ''
    if (search.length < 1 || search.length > 50) return invalid('search', 'search phải có từ 1 đến 50 ký tự')
    const limit = query?.limit === undefined ? 8 : Number(query.limit)
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) return invalid('limit', 'limit phải là số nguyên từ 1 đến 20')
    const needle = foldVietnamese(search)
    const found = INGREDIENTS
      .filter((item) => foldVietnamese(item.name).startsWith(needle))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      .slice(0, limit)
    return ok(clone(found))
  }],
  // Công khai. Dữ liệu giả vì backend chưa có endpoint này.
  ['GET', '/allergy-groups', () => ok(clone(ALLERGY_GROUPS))],

  // Contract 8.7: một cảm xúc mỗi người và bài viết.
  ['PUT', '/posts/:id/reaction', ({ params, body, session, userId }) => {
    if (!session) return unauthorized()
    const post = findVisiblePost(params.id, userId)
    if (!post) return notFound('Không tìm thấy bài viết')
    const value = body?.value
    if (value !== null && value !== 'like' && value !== 'dislike') return invalid('value', 'Giá trị phải là like, dislike hoặc null')
    const map = (state.reactions[post.id] ??= {})
    if (value === null) delete map[userId]
    else map[userId] = value
    const { like_count, dislike_count, my_reaction } = reactionCounts(post.id, userId)
    return ok({ my_reaction, like_count, dislike_count })
  }],

  // Contract 8.5. Công khai, danh sách phẳng cũ trước, cha bị ẩn thì con vẫn giữ parent_id của cha.
  ['GET', '/posts/:id/comments', ({ params, query, userId }) => {
    if (!findVisiblePost(params.id, userId)) return notFound('Không tìm thấy bài viết')
    const items = visibleComments(params.id).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)
    return paginate(items, query, commentOut)
  }],
  ['POST', '/posts/:id/comments', ({ params, body, session, userId }) => {
    if (!session) return unauthorized()
    if (!findVisiblePost(params.id, userId)) return notFound('Không tìm thấy bài viết')
    if (blank(body?.content)) return invalid('content', 'Bình luận không được để trống')
    if ([...body.content.trim()].length > 2000) return invalid('content', 'Bình luận không được vượt quá 2000 ký tự')
    let parentId = null
    if (body.parent_id !== undefined && body.parent_id !== null) {
      if (!isPositiveInt(body.parent_id)) return invalid('parent_id', 'parent_id phải là số nguyên dương')
      const parent = visibleComments(params.id).find((c) => c.id === body.parent_id)
      if (!parent) return invalid('parent_id', 'Bình luận cha không hợp lệ, không công khai hoặc thuộc bài khác')
      parentId = parent.id
    }
    const comment = {
      id: newId(), post_id: params.id, parent_id: parentId, author: { id: userId, display_name: session.displayName || 'Bạn' },
      content: body.content.trim(), created_at: nowIso(), edited_at: null,
    }
    state.comments.push(comment)
    return created(commentOut(comment))
  }],
  // BE19 (chưa có trong contract). Mỗi lần gọi ghi một lượt chia sẻ.
  ['POST', '/posts/:id/share', ({ params, session, userId }) => {
    if (!session) return unauthorized()
    const post = findVisiblePost(params.id, userId)
    if (!post) return notFound('Không tìm thấy bài viết')
    state.shares[post.id] = (state.shares[post.id] ?? 0) + 1
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'
    return ok({ share_count: state.shares[post.id], share_url: `${origin}/posts/${post.id}` })
  }],

  ['POST', '/reports', ({ body, session, userId }) => {
    if (!session) return unauthorized()
    const targetType = body?.target_type
    if (targetType !== 'POST' && targetType !== 'COMMENT') return invalid('target_type', 'Loại nội dung phải là POST hoặc COMMENT')
    if (!isPositiveInt(body?.target_id)) return invalid('target_id', 'target_id phải là số nguyên dương')
    if (blank(body?.reason)) return invalid('reason', 'Phải chọn lý do báo cáo')
    const exists = targetType === 'POST'
      ? Boolean(findVisiblePost(body.target_id))
      : state.comments.some((c) => c.id === body.target_id && !c.hidden)
    if (!exists) return notFound('Không tìm thấy nội dung bị báo cáo')
    const key = `${userId}|${targetType}|${body.target_id}`
    if (state.reportedBy.has(key)) return fail(409, 'REPORT_ALREADY_EXISTS', 'Bạn đã báo cáo nội dung này')
    state.reportedBy.add(key)
    const report = {
      id: newId(), target_type: targetType, target_id: body.target_id, reason: body.reason.trim(), status: 'PENDING',
      reporter_id: userId, resolved_by: null, resolved_at: null, resolution_reason: null, created_at: nowIso(),
    }
    state.reports.push(report)
    return created({ id: report.id, target_type: targetType, target_id: body.target_id, status: 'PENDING' })
  }],

  // Mock coi mọi người đã đăng nhập là quản trị viên. Để thử nhánh 403 dùng __citrusMock.failNext(403).
  ['GET', '/admin/reports', ({ query, session }) => {
    if (!session) return unauthorized()
    const status = query?.status
    if (status !== undefined && !REPORT_STATUSES.includes(status)) return invalid('status', 'Trạng thái phải là PENDING, RESOLVED hoặc DISMISSED')
    const items = state.reports
      .filter((r) => !status || r.status === status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
    return paginate(items, query, (report) => {
      const target = report.target_type === 'POST'
        ? state.posts.find((p) => p.id === report.target_id)
        : state.comments.find((c) => c.id === report.target_id)
      return { ...clone(report), target_author_id: target?.author?.id ?? null }
    })
  }],
  ['PUT', '/admin/reports/:id/resolution', ({ params, body, session, userId }) => {
    if (!session) return unauthorized()
    const decision = body?.decision
    if (decision !== 'RESOLVED' && decision !== 'DISMISSED') return invalid('decision', 'decision phải là RESOLVED hoặc DISMISSED')
    if (blank(body?.reason)) return invalid('reason', 'Phải nhập lý do xử lý')
    const report = state.reports.find((r) => r.id === params.id)
    if (!report) return notFound('Không tìm thấy báo cáo')
    if (report.status !== 'PENDING') return fail(409, 'REPORT_ALREADY_PROCESSED', 'Báo cáo đã được xử lý')
    if (decision === 'RESOLVED') {
      // Một quyết định vi phạm xử lý mọi báo cáo còn chờ của cùng đích.
      const list = report.target_type === 'POST' ? state.posts : state.comments
      const target = list.find((item) => item.id === report.target_id)
      if (!target) return notFound('Không tìm thấy nội dung cần ẩn')
      target.hidden = true
      for (const pending of state.reports.filter((r) => r.status === 'PENDING' && r.target_type === report.target_type && r.target_id === report.target_id)) {
        Object.assign(pending, { status: 'RESOLVED', resolved_by: userId, resolved_at: nowIso(), resolution_reason: body.reason.trim() })
      }
    } else {
      Object.assign(report, { status: 'DISMISSED', resolved_by: userId, resolved_at: nowIso(), resolution_reason: body.reason.trim() })
    }
    return ok({ id: report.id, status: report.status })
  }],
  // Dùng :userId (không phải :id) vì mock chỉ ép :id thành số nguyên.
  ['PUT', '/admin/users/:userId/status', ({ params, body, session, userId }) => {
    if (!session) return unauthorized()
    if (!UUID_RE.test(params.userId)) return invalid('id', 'id tài khoản phải là UUID')
    const status = body?.status
    if (status !== 'LOCKED' && status !== 'ACTIVE') return invalid('status', 'status phải là LOCKED hoặc ACTIVE')
    if (blank(body?.reason)) return invalid('reason', 'Phải nhập lý do')
    if (params.userId === userId) return invalid('id', 'Không thể khóa hoặc mở khóa chính tài khoản của bạn')
    const known = new Set([
      ...state.posts.map((p) => p.author.id), ...state.comments.map((c) => c.author.id), ...state.reports.map((r) => r.reporter_id),
    ])
    if (!known.has(params.userId)) return notFound('Không tìm thấy tài khoản')
    state.userStatus[params.userId] = status
    return ok({ id: params.userId, status })
  }],
]

const compiled = routes.map(([method, pattern, handler]) => ({
  method,
  handler,
  keys: [...pattern.matchAll(/:(\w+)/g)].map((m) => m[1]),
  regex: new RegExp(`^${pattern.replace(/:\w+/g, '([^/]+)')}$`),
}))

export async function handleMockRequest({ method, path, query, body, session, signal }) {
  await delay(options.latencyMs, signal)
  if (failNextStatus !== null) {
    const status = failNextStatus
    failNextStatus = null
    return (FAILURES[status] ?? FAILURES[500])()
  }
  for (const route of compiled) {
    if (route.method !== method) continue
    const match = route.regex.exec(path)
    if (!match) continue
    const params = Object.fromEntries(route.keys.map((key, i) => [key, decodeURIComponent(match[i + 1])]))
    // Contract: :id phải là số nguyên dương, ngược lại 400 VALIDATION_ERROR.
    if ('id' in params) {
      if (!/^[1-9]\d{0,14}$/.test(params.id)) return invalid('id', 'Định danh (id) phải là số nguyên dương')
      params.id = Number(params.id)
    }
    const result = route.handler({ params, query, body: body === undefined ? undefined : clone(body), session, userId: session?.userId ?? null })
    return { status: result.status, body: result.body === null ? null : clone(result.body) }
  }
  return notFound('Endpoint không tồn tại')
}
