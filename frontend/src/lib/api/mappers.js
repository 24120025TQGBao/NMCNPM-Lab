// Nơi DUY NHẤT biết tên trường của API và tên cột DB. Component chỉ dùng model camelCase trả về từ đây.
// Mọi hàm chịu được trường thiếu (contract có thể thay đổi): trả null hoặc giá trị mặc định thay vì ném lỗi.
// ID: post/dish/ingredient là số nguyên, author.id là UUID (api.md v1.0). Mapper giữ nguyên giá trị API trả, không ép kiểu khi đọc.

const str = (v) => (typeof v === 'string' ? v : null)
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
// Số đếm có thể không có trong response (BE19 chưa trả trên GET /posts): null nghĩa là chưa biết, giao diện ẩn thay vì hiện 0.
const optCount = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

// { page, limit, total } theo contract; thiếu meta thì suy ra từ số phần tử (dạng mảng thuần trên main).
export function mapMeta(meta, fallbackLength = 0) {
  return {
    page: num(meta?.page) ?? 1,
    limit: num(meta?.limit) ?? fallbackLength,
    total: num(meta?.total) ?? fallbackLength,
  }
}

// Nhận cả: { id, name } (contract) và { ma_mon, ten_mon, mo_ta_ngan, hinh_anh } (cột DB mà main đang trả).
export function mapDish(raw) {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: raw.id ?? raw.ma_mon ?? null,
    name: str(raw.name) ?? str(raw.ten_mon) ?? '',
    description: str(raw.description) ?? str(raw.mo_ta_ngan) ?? '',
    imageUrl: str(raw.image_url) ?? str(raw.hinh_anh),
    cookTimeMinutes: num(raw.cook_time_minutes),
    isIncomplete: raw.is_incomplete === true,
    allergyAssessed: Array.isArray(raw.unknown_allergy_ingredient_ids) && typeof raw.is_incomplete === 'boolean',
    unknownAllergyIngredientIds: Array.isArray(raw.unknown_allergy_ingredient_ids) ? raw.unknown_allergy_ingredient_ids : [],
    unknownAllergyIngredients: Array.isArray(raw.unknown_allergy_ingredients) ? raw.unknown_allergy_ingredients : [],
  }
}

// Danh sách món: chấp nhận mảng thuần (main) hoặc { data, meta } (contract).
export function mapDishList(body) {
  const items = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : []
  const data = items.map(mapDish).filter(Boolean)
  return { data, meta: mapMeta(Array.isArray(body) ? null : body?.meta, data.length) }
}

export function mapAuthor(raw) {
  if (!raw || typeof raw !== 'object') return null
  return { id: raw.id ?? null, displayName: str(raw.display_name) ?? '' }
}

// quantity: null nghĩa là "Tùy khẩu vị" (G7).
export function mapIngredient(raw) {
  const quantity = num(raw?.quantity)
  return {
    ingredientId: raw?.ingredient_id ?? null,
    name: str(raw?.name) ?? '',
    quantity,
    unit: str(raw?.unit),
    toTaste: quantity === null,
    role: raw?.role === 'PRIMARY' ? 'PRIMARY' : 'SECONDARY', // api.md v1.0
  }
}

export function mapStep(raw, index = 0) {
  return { order: num(raw?.order) ?? index + 1, content: str(raw?.content) ?? '' }
}

function mapPostBase(raw) {
  return {
    id: raw?.id ?? null,
    type: str(raw?.type) ?? 'RECIPE', // contract chưa có `type` (api-assumptions.md)
    title: str(raw?.title) ?? '',
    content: str(raw?.content) ?? '',
    createdAt: str(raw?.created_at),
    updatedAt: str(raw?.updated_at),
    editedAt: str(raw?.edited_at),
    dish: raw?.dish ? { id: raw.dish.id ?? null, name: str(raw.dish.name) ?? '' } : null,
    author: mapAuthor(raw?.author),
    status: str(raw?.status) ?? 'PUBLISHED',
    likeCount: optCount(raw?.like_count),
    dislikeCount: optCount(raw?.dislike_count), // chỉ có ở contract 8.7; BE19 và giao diện chưa dùng
    commentCount: optCount(raw?.comment_count),
    shareCount: optCount(raw?.share_count),
    // 'like' | 'dislike' | null (chưa thả) | undefined (response không có my_reaction nên chưa biết).
    myReaction: raw?.my_reaction === 'like' || raw?.my_reaction === 'dislike' ? raw.my_reaction : raw?.my_reaction === null ? null : undefined,
    // Chỉ bài đánh giá quán (BE23 / contract 10.6):
    rating: num(raw?.rating),
    pricePaid: num(raw?.price_paid),
    restaurant: raw?.restaurant
      ? {
        id: raw.restaurant.id ?? null,
        name: str(raw.restaurant.name) ?? '',
        address: str(raw.restaurant.address) ?? '',
        priceRange: str(raw.restaurant.price_range),
      }
      : null,
  }
}

// Bài trong danh sách. Contract thật chưa có số nguyên liệu/bước nên suy ra từ mảng nếu có, nếu không dùng *_count.
export function mapPostSummary(raw) {
  const post = mapPostBase(raw)
  return {
    ...post,
    ingredientCount: Array.isArray(raw?.ingredients) ? raw.ingredients.length : count(raw?.ingredient_count),
    stepCount: Array.isArray(raw?.steps) ? raw.steps.length : count(raw?.step_count),
  }
}

export function mapPostDetail(raw) {
  const ingredients = Array.isArray(raw?.ingredients) ? raw.ingredients.map(mapIngredient) : []
  const steps = (Array.isArray(raw?.steps) ? raw.steps.map(mapStep) : []).sort((a, b) => a.order - b.order)
  return { ...mapPostBase(raw), ingredients, steps, ingredientCount: ingredients.length, stepCount: steps.length }
}

export function mapPostPage(body) {
  const items = Array.isArray(body?.data) ? body.data : []
  return { data: items.map(mapPostSummary), meta: mapMeta(body?.meta, items.length) }
}

// Contract 8.5: danh sách phẳng, luôn có parent_id (null là bình luận gốc). BE19 (POST) chưa trả parent_id.
export function mapComment(raw) {
  const editedAt = str(raw?.edited_at)
  const parent = raw?.parent_id
  return {
    id: raw?.id ?? null,
    postId: raw?.post_id ?? null,
    parentId: Number.isSafeInteger(parent) && parent > 0 ? parent : null,
    content: str(raw?.content) ?? '',
    author: mapAuthor(raw?.author),
    createdAt: str(raw?.created_at),
    editedAt,
    edited: editedAt !== null,
  }
}

// Contract 8.3. Không có excerpt/số lần báo cáo: giao diện chỉ hiện liên kết tới đích.
// status: 'PENDING' | 'RESOLVED' | 'DISMISSED'. Trường chưa xử lý là null.
// PUT /api/posts/:id/reaction: BE19 trả { my_reaction, like_count }; contract 8.7 còn có dislike_count.
export function mapReactionResult(raw) {
  return {
    myReaction: raw?.my_reaction === 'like' || raw?.my_reaction === 'dislike' ? raw.my_reaction : null,
    likeCount: optCount(raw?.like_count),
    dislikeCount: optCount(raw?.dislike_count),
  }
}

// POST /api/posts/:id/share (BE19, chưa có trong contract): { share_count, share_url }.
export function mapShareResult(raw) {
  return { shareCount: optCount(raw?.share_count), shareUrl: str(raw?.share_url) }
}

export function mapReport(raw) {
  return {
    id: raw?.id ?? null,
    targetType: str(raw?.target_type), // 'POST' | 'COMMENT'
    targetId: raw?.target_id ?? null,
    targetAuthorId: str(raw?.target_author_id),
    reason: str(raw?.reason) ?? '',
    status: str(raw?.status) ?? 'PENDING',
    reporterId: str(raw?.reporter_id),
    resolvedBy: str(raw?.resolved_by),
    resolvedAt: str(raw?.resolved_at),
    resolutionReason: str(raw?.resolution_reason),
    createdAt: str(raw?.created_at),
  }
}

// GET /api/ingredients (contract 7.2): { id, name, is_basic_pantry }.
export function mapIngredientOption(raw) {
  return {
    id: Number.isSafeInteger(raw?.id) && raw.id > 0 ? raw.id : null,
    name: str(raw?.name) ?? '',
    isBasicPantry: raw?.is_basic_pantry === true,
  }
}

// Hồ sơ (contract 8.1): { display_name, avatar_url, dietary_notes }.
export function mapProfile(raw) {
  return {
    displayName: str(raw?.display_name) ?? '',
    avatarUrl: str(raw?.avatar_url),
    dietaryNotes: str(raw?.dietary_notes),
  }
}

// Luôn gửi đủ ba trường; chuỗi rỗng (sau trim) thành null cho ảnh và ghi chú. Không có user_id.
export function toProfileBody({ displayName, avatarUrl, dietaryNotes }) {
  const nullable = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  return {
    display_name: typeof displayName === 'string' ? displayName.trim() : '',
    avatar_url: nullable(avatarUrl),
    dietary_notes: nullable(dietaryNotes),
  }
}

const positiveInt = (v) => (Number.isSafeInteger(v) && v > 0 ? v : null)

// Dị ứng (contract 8.1/D5): response có tên chuẩn từ DB; PUT chỉ gửi ID/type.
export function mapAllergies(raw) {
  const groups = Array.isArray(raw?.allergy_group_ids) ? raw.allergy_group_ids.map(positiveInt).filter((id) => id !== null) : []
  const restrictions = (Array.isArray(raw?.ingredient_restrictions) ? raw.ingredient_restrictions : [])
    .map((row) => ({ ingredientId: positiveInt(row?.ingredient_id), type: row?.type === 'AVOID' ? 'AVOID' : row?.type === 'ALLERGY' ? 'ALLERGY' : null, name: str(row?.name) }))
    .filter((row) => row.ingredientId !== null && row.type !== null)
  return { allergyGroupIds: groups, ingredientRestrictions: restrictions }
}

// PUT thay thế toàn bộ: luôn gửi cả hai mảng.
export function toAllergiesBody({ allergyGroupIds = [], ingredientRestrictions = [] }) {
  return {
    allergy_group_ids: allergyGroupIds,
    ingredient_restrictions: ingredientRestrictions.map((row) => ({ ingredient_id: row.ingredientId, type: row.type })),
  }
}

// GET /api/allergy-groups: { id, slug, name }.
export function mapAllergyGroup(raw) {
  return { id: positiveInt(raw?.id), slug: str(raw?.slug) ?? '', name: str(raw?.name) ?? '' }
}

// Kết quả PUT /admin/reports/:id/resolution và PUT /admin/users/:id/status: { id, status }.
export function mapModerationResult(raw) {
  return { id: raw?.id ?? null, status: str(raw?.status) }
}

export function mapRecipeSummary(raw) {
  const ingredientCount = Array.isArray(raw?.ingredients) ? raw.ingredients.length : count(raw?.ingredient_count)
  return {
    id: raw?.id ?? null,
    dishId: raw?.dish_id ?? null,
    name: str(raw?.name) ?? '',
    servings: num(raw?.servings),
    prepTimeMinutes: num(raw?.prep_time_minutes),
    ingredientCount,
    incomplete: raw?.incomplete === true,
  }
}

export function mapRecipeDetail(raw) {
  const ingredients = Array.isArray(raw?.ingredients) ? raw.ingredients.map(mapIngredient) : []
  const steps = (Array.isArray(raw?.steps) ? raw.steps.map(mapStep) : []).sort((a, b) => a.order - b.order)
  return { ...mapRecipeSummary(raw), ingredients, steps, ingredientCount: ingredients.length }
}

// Danh sách chung: áp mapper cho { data: [...], meta }.
export function mapPage(body, mapItem) {
  const items = Array.isArray(body?.data) ? body.data : []
  return { data: items.map(mapItem), meta: mapMeta(body?.meta, items.length) }
}

export const unwrap = (body) => body?.data ?? null

// api.md v1.0: dish_id và ingredient_id là SỐ NGUYÊN, backend từ chối chuỗi ("17"). Ô chọn trả chuỗi nên ép ở đây.
const toIntegerId = (v) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v)

// Dữ liệu gửi lên: model giao diện -> body contract (snake_case).
export function toCreatePostBody(input) {
  const body = {
    dish_id: toIntegerId(input.dishId),
    title: input.title,
    ingredients: (input.ingredients ?? []).map((i) => {
      const row = { quantity: i.toTaste ? null : i.quantity ?? null, unit: i.unit || null }
      if (i.role !== undefined) row.role = i.role
      if (i.ingredientId) row.ingredient_id = toIntegerId(i.ingredientId)
      else row.name = i.name
      return row
    }),
    steps: (input.steps ?? []).map((s) => ({ content: typeof s === 'string' ? s : s.content })),
  }
  if (input.content) body.content = input.content // backend nhánh BE04 nhận `content` (chưa có trong api.md)
  if (input.status) body.status = input.status // giả định: 'DRAFT' | 'PUBLISHED'
  return body
}

// Contract 10.9: Bản nháp RECIPE { id, type: "RECIPE", data: { ... }, updated_at }.
export function mapDraftData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { dishId: null, dishName: null, title: '', content: '', ingredients: [], steps: [] }
  }
  return {
    dishId: raw.dish_id ?? null,
    dishName: str(raw.dish?.name) ?? str(raw.dish_name),
    title: str(raw.title) ?? '',
    content: str(raw.content) ?? '',
    ingredients: Array.isArray(raw.ingredients) ? raw.ingredients.map(mapIngredient) : [],
    steps: Array.isArray(raw.steps) ? raw.steps.map(mapStep) : [],
  }
}

export function mapDraft(raw) {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: raw.id ?? null,
    type: str(raw.type) ?? 'RECIPE',
    data: mapDraftData(raw.data),
    updatedAt: str(raw.updated_at),
  }
}

export function mapDraftPage(body) {
  const items = Array.isArray(body?.data) ? body.data : []
  return { data: items.map(mapDraft).filter(Boolean), meta: mapMeta(body?.meta, items.length) }
}

// Contract 10.9: Body { data: { ... } } với một phần body RECIPE; được phép thiếu trường.
export function toDraftBody(input) {
  const data = {}
  const dishId = toIntegerId(input?.dishId)
  if (dishId !== null && dishId !== undefined && dishId !== '') data.dish_id = dishId
  if (typeof input?.title === 'string' && input.title.trim()) data.title = input.title.trim()
  if (typeof input?.content === 'string' && input.content.trim()) data.content = input.content.trim()

  const ingredients = (input?.ingredients ?? [])
    .filter((i) => i && (i.ingredientId || (typeof i.name === 'string' && i.name.trim()) || i.quantity != null || (typeof i.unit === 'string' && i.unit.trim()) || i.toTaste || i.role === 'PRIMARY'))
    .map((i) => {
      const row = {
        quantity: i.toTaste ? null : (typeof i.quantity === 'number' && Number.isFinite(i.quantity) && i.quantity > 0 ? i.quantity : null),
        unit: typeof i.unit === 'string' && i.unit.trim() ? i.unit.trim() : null,
        role: i.role === 'PRIMARY' ? 'PRIMARY' : 'SECONDARY',
      }
      if (i.ingredientId) row.ingredient_id = toIntegerId(i.ingredientId)
      if (typeof i.name === 'string' && i.name.trim()) row.name = i.name.trim()
      return row
    })
  data.ingredients = ingredients

  const steps = (input?.steps ?? [])
    .map((s) => (typeof s === 'string' ? s : s?.content ?? '').trim())
    .filter(Boolean)
    .map((content) => ({ content }))
  data.steps = steps

  return { data }
}
