import { vi } from '../../i18n/vi'

const t = vi.createPost.validation

// Chấp nhận dấu phẩy thập phân ("1,5"). Trả NaN nếu không phải số hữu hạn.
export function parseQuantity(text) {
  const normalized = String(text ?? '').trim().replace(',', '.')
  if (!normalized) return NaN
  return Number(normalized)
}

export function validateIngredientList(ingredients) {
  if (ingredients.length < 1) return t.ingredientsRequired
  if (ingredients.length > 50) return t.ingredientsTooMany
  return ingredients.some((row) => row.role === 'PRIMARY') ? '' : t.primaryIngredientRequired
}

// Khớp bảng validation của POST /api/posts. Khóa lỗi dùng đúng tên trường của API
// (dish_id, title, ingredients[0].quantity...) để lỗi 400 từ máy chủ và lỗi phía giao diện dùng chung một chỗ hiển thị.
// form: { dishId, title, content, ingredients[{name, quantity, unit, toTaste, role}], steps[{content}] }
export function validatePostForm(form) {
  const errors = {}
  if (!form.dishId) errors.dish_id = t.dishRequired
  const title = form.title.trim()
  if (title.length < 3 || title.length > 150) errors.title = t.titleLength
  if (form.content.trim().length > 2000) errors.content = t.contentTooLong

  const ingredientListError = validateIngredientList(form.ingredients)
  if (ingredientListError) errors.ingredients = ingredientListError
  form.ingredients.forEach((row, i) => {
    if (!row.name.trim()) errors[`ingredients[${i}].name`] = t.ingredientNameRequired
    if (!row.toTaste) {
      const q = parseQuantity(row.quantity)
      if (!Number.isFinite(q) || q <= 0) errors[`ingredients[${i}].quantity`] = t.quantityPositive
    }
    if (row.unit.trim().length > 30) errors[`ingredients[${i}].unit`] = t.unitLength
  })

  if (form.steps.length < 1) errors.steps = t.stepsRequired
  else if (form.steps.length > 50) errors.steps = t.stepsTooMany
  form.steps.forEach((row, i) => {
    const text = row.content.trim()
    if (!text) errors[`steps[${i}].content`] = t.stepRequired
    else if (text.length > 1000) errors[`steps[${i}].content`] = t.stepTooLong
  })
  return errors
}

// Dữ liệu gửi cho posts.create / posts.update (service tự đổi sang snake_case và ép dish_id về số).
export function toPostInput(form) {
  const content = form.content.trim()
  return {
    dishId: form.dishId,
    title: form.title.trim(),
    ...(content ? { content } : {}),
    ingredients: form.ingredients.map((row) => ({
      ...(row.ingredientId ? { ingredientId: row.ingredientId } : {}),
      name: row.name.trim(),
      quantity: row.toTaste ? null : parseQuantity(row.quantity),
      unit: row.unit.trim() || null,
      toTaste: row.toTaste,
      role: row.role,
    })),
    steps: form.steps.map((row) => ({ content: row.content.trim() })),
  }
}

// Kiểm tra nhẹ cho bản nháp (contract 10.9: được phép thiếu trường, chỉ báo lỗi khi nhập sai kiểu/vượt độ dài).
export function validateDraftForm(form) {
  const errors = {}
  if (form.title.trim().length > 150) errors.title = t.titleLength
  if (form.content.trim().length > 2000) errors.content = t.contentTooLong
  if (form.ingredients.length > 50) errors.ingredients = t.ingredientsTooMany
  form.ingredients.forEach((row, i) => {
    if (!row.toTaste && String(row.quantity ?? '').trim() !== '') {
      const q = parseQuantity(row.quantity)
      if (!Number.isFinite(q) || q <= 0) errors[`ingredients[${i}].quantity`] = t.quantityPositive
    }
    if (row.unit.trim().length > 30) errors[`ingredients[${i}].unit`] = t.unitLength
  })
  if (form.steps.length > 50) errors.steps = t.stepsTooMany
  form.steps.forEach((row, i) => {
    if (row.content.trim().length > 1000) errors[`steps[${i}].content`] = t.stepTooLong
  })
  return errors
}

export function hasAnyDraftContent(form) {
  return Boolean(form.dishId) ||
    form.title.trim() !== '' ||
    form.content.trim() !== '' ||
    form.ingredients.some((r) => r.name.trim() || String(r.quantity ?? '').trim() || r.unit.trim() || r.toTaste || r.role === 'PRIMARY') ||
    form.steps.some((r) => r.content.trim())
}

export function toDraftInput(form) {
  return {
    dishId: form.dishId ?? null,
    title: form.title.trim(),
    content: form.content.trim(),
    ingredients: form.ingredients.map((row) => {
      const parsed = row.toTaste ? null : parseQuantity(row.quantity)
      return {
        ...(row.ingredientId ? { ingredientId: row.ingredientId } : {}),
        name: row.name.trim(),
        quantity: Number.isFinite(parsed) && parsed > 0 ? parsed : null,
        unit: row.unit.trim() || null,
        toTaste: row.toTaste,
        role: row.role,
      }
    }),
    steps: form.steps.map((row) => ({ content: row.content.trim() })),
  }
}
