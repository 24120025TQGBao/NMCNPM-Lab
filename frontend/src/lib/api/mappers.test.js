import { describe, expect, it } from 'vitest'
import { mapAllergies, mapAllergyGroup, mapComment, mapDish, mapDishList, mapDraft, mapDraftPage, mapIngredientOption, mapModerationResult, mapPostDetail, mapPostPage, mapPostSummary, mapProfile, mapReactionResult, mapReport, mapShareResult, toAllergiesBody, toCreatePostBody, toDraftBody, toProfileBody } from './mappers'

describe('mapDish', () => {
  it('maps the DB-column shape returned by main', () => {
    expect(mapDish({ ma_mon: 'a1', ten_mon: 'Phở bò', mo_ta_ngan: 'Mô tả', hinh_anh: 'http://x/y.png' }))
      .toEqual({ id: 'a1', name: 'Phở bò', description: 'Mô tả', imageUrl: 'http://x/y.png', cookTimeMinutes: null, isIncomplete: false, allergyAssessed: false, unknownAllergyIngredientIds: [], unknownAllergyIngredients: [] })
  })
  it('maps the contract shape { id, name }', () => {
    expect(mapDish({ id: 7, name: 'Cơm tấm', cook_time_minutes: 60 })).toEqual({ id: 7, name: 'Cơm tấm', description: '', imageUrl: null, cookTimeMinutes: 60, isIncomplete: false, allergyAssessed: false, unknownAllergyIngredientIds: [], unknownAllergyIngredients: [] })
  })
  it('returns null for non-objects', () => {
    expect(mapDish(null)).toBeNull()
  })
})

describe('mapDishList', () => {
  it('accepts a bare array and derives meta', () => {
    const r = mapDishList([{ ma_mon: '1', ten_mon: 'A' }, { ma_mon: '2', ten_mon: 'B' }])
    expect(r.data.map((d) => d.name)).toEqual(['A', 'B'])
    expect(r.meta).toEqual({ page: 1, limit: 2, total: 2 })
  })
  it('accepts { data, meta }', () => {
    const r = mapDishList({ data: [{ id: '1', name: 'A' }], meta: { page: 2, limit: 20, total: 37 } })
    expect(r.data).toHaveLength(1)
    expect(r.meta).toEqual({ page: 2, limit: 20, total: 37 })
  })
  it('treats garbage as empty', () => {
    expect(mapDishList(null)).toEqual({ data: [], meta: { page: 1, limit: 0, total: 0 } })
  })
})

const rawPost = {
  id: 'p1', title: 'Phở', created_at: '2026-11-06T09:30:00.000Z',
  dish: { id: 'd1', name: 'Phở bò' }, author: { id: 'u1', display_name: 'Minh' },
}

describe('post mappers', () => {
  it('maps a contract list item to camelCase with defaults for missing optional fields', () => {
    const p = mapPostSummary(rawPost)
    expect(p).toMatchObject({
      id: 'p1', title: 'Phở', type: 'RECIPE', status: 'PUBLISHED', createdAt: '2026-11-06T09:30:00.000Z',
      dish: { id: 'd1', name: 'Phở bò' }, author: { id: 'u1', displayName: 'Minh' },
      likeCount: null, dislikeCount: null, commentCount: null, shareCount: null, myReaction: undefined, ingredientCount: 0, stepCount: 0, restaurant: null,
    })
    expect(p).not.toHaveProperty('email')
  })

  it('maps detail: quantity null means toTaste, steps sorted by order', () => {
    const p = mapPostDetail({
      ...rawPost,
      ingredients: [{ ingredient_id: 'i1', name: 'thịt bò', quantity: 500, unit: 'g' }, { name: 'muối', quantity: null, unit: null }],
      steps: [{ order: 2, content: 'b' }, { order: 1, content: 'a' }],
    })
    expect(p.ingredients[0]).toEqual({ ingredientId: 'i1', name: 'thịt bò', quantity: 500, unit: 'g', toTaste: false, role: 'SECONDARY' })
    expect(p.ingredients[1]).toMatchObject({ name: 'muối', quantity: null, toTaste: true })
    expect(p.steps.map((s) => s.content)).toEqual(['a', 'b'])
    expect(p.ingredientCount).toBe(2)
    expect(p.stepCount).toBe(2)
  })

  it('maps a page with meta', () => {
    const r = mapPostPage({ data: [rawPost], meta: { page: 1, limit: 20, total: 1 } })
    expect(r.data[0].id).toBe('p1')
    expect(r.meta.total).toBe(1)
  })

  it('does not throw on empty or malformed input', () => {
    expect(mapPostDetail(null)).toMatchObject({ id: null, ingredients: [], steps: [] })
    expect(mapPostPage(undefined).data).toEqual([])
  })
})

describe('toCreatePostBody', () => {
  it('sends dish_id and ingredient_id as integers even when the form gives strings', () => {
    const body = toCreatePostBody({
      dishId: '17', title: 'T',
      ingredients: [{ ingredientId: '100', name: 'x', quantity: 1 }, { name: 'muối', toTaste: true }],
      steps: ['a'],
    })
    expect(body.dish_id).toBe(17)
    expect(body.ingredients[0].ingredient_id).toBe(100)
    expect(body.ingredients[0]).not.toHaveProperty('role')
  })

  it('builds a snake_case body with roles, null quantity for toTaste, and ingredient_id precedence', () => {
    const body = toCreatePostBody({
      dishId: 'd1', title: 'T', content: 'C',
      ingredients: [
        { name: 'hành', quantity: 1, unit: 'củ', role: 'PRIMARY' },
        { ingredientId: 'i1', name: 'muối', quantity: 5, toTaste: true, role: 'SECONDARY' },
      ],
      steps: [{ content: 'a' }, 'b'],
    })
    expect(body).toEqual({
      dish_id: 'd1', title: 'T', content: 'C',
      ingredients: [
        { name: 'hành', quantity: 1, unit: 'củ', role: 'PRIMARY' },
        { ingredient_id: 'i1', quantity: null, unit: null, role: 'SECONDARY' },
      ],
      steps: [{ content: 'a' }, { content: 'b' }],
    })
  })
})

describe('profile mappers (contract 8.1)', () => {
  it('maps a profile between snake_case and camelCase', () => {
    expect(mapProfile({ display_name: 'Minh', avatar_url: null, dietary_notes: 'Ít cay' }))
      .toEqual({ displayName: 'Minh', avatarUrl: null, dietaryNotes: 'Ít cay' })
    expect(mapProfile(null)).toEqual({ displayName: '', avatarUrl: null, dietaryNotes: null })
  })
  it('always sends all three fields, turning blank avatar and notes into null and trimming', () => {
    expect(toProfileBody({ displayName: '  Minh  ', avatarUrl: '   ', dietaryNotes: '' }))
      .toEqual({ display_name: 'Minh', avatar_url: null, dietary_notes: null })
    expect(toProfileBody({ displayName: 'Minh', avatarUrl: ' https://x.test/a.png ', dietaryNotes: ' Ít cay ' }))
      .toEqual({ display_name: 'Minh', avatar_url: 'https://x.test/a.png', dietary_notes: 'Ít cay' })
  })
  it('never sends user_id', () => {
    const body = toProfileBody({ displayName: 'a', userId: 'x', user_id: 'y' })
    expect(Object.keys(body).sort()).toEqual(['avatar_url', 'dietary_notes', 'display_name'])
    expect(Object.keys(toAllergiesBody({ user_id: 'z' })).sort()).toEqual(['allergy_group_ids', 'ingredient_restrictions'])
  })
})

describe('allergy mappers', () => {
  it('maps restrictions and drops invalid rows', () => {
    expect(mapAllergies({
      allergy_group_ids: [2, 'x', -1, 5],
      ingredient_restrictions: [{ ingredient_id: 100, type: 'ALLERGY' }, { ingredient_id: 210, type: 'AVOID' }, { ingredient_id: 3, type: 'OTHER' }, { type: 'AVOID' }],
    })).toEqual({
      allergyGroupIds: [2, 5],
      ingredientRestrictions: [{ ingredientId: 100, type: 'ALLERGY', name: null }, { ingredientId: 210, type: 'AVOID', name: null }],
    })
    expect(mapAllergies(null)).toEqual({ allergyGroupIds: [], ingredientRestrictions: [] })
  })
  it('always sends both arrays, using [] when empty', () => {
    expect(toAllergiesBody({})).toEqual({ allergy_group_ids: [], ingredient_restrictions: [] })
    expect(toAllergiesBody({ allergyGroupIds: [2], ingredientRestrictions: [{ ingredientId: 100, type: 'ALLERGY' }] }))
      .toEqual({ allergy_group_ids: [2], ingredient_restrictions: [{ ingredient_id: 100, type: 'ALLERGY' }] })
  })
  it('maps an allergy group', () => {
    expect(mapAllergyGroup({ id: 2, slug: 'hai-san', name: 'Hải sản' })).toEqual({ id: 2, slug: 'hai-san', name: 'Hải sản' })
    expect(mapAllergyGroup({ id: 'x' })).toEqual({ id: null, slug: '', name: '' })
  })
  it('keeps the canonical response name while excluding it from the PUT body', () => {
    const mapped = mapAllergies({ allergy_group_ids: [], ingredient_restrictions: [{ ingredient_id: 7, type: 'ALLERGY', name: 'Tôm sú' }] })
    expect(mapped.ingredientRestrictions).toEqual([{ ingredientId: 7, type: 'ALLERGY', name: 'Tôm sú' }])
    expect(toAllergiesBody(mapped)).toEqual({ allergy_group_ids: [], ingredient_restrictions: [{ ingredient_id: 7, type: 'ALLERGY' }] })
  })
})

describe('mapIngredientOption (contract 7.2)', () => {
  it('maps id, name and the pantry flag', () => {
    expect(mapIngredientOption({ id: 5, name: 'Cà chua', is_basic_pantry: false })).toEqual({ id: 5, name: 'Cà chua', isBasicPantry: false })
    expect(mapIngredientOption({ id: 9, name: 'Muối', is_basic_pantry: true }).isBasicPantry).toBe(true)
  })
  it('does not accept a non-integer id (it would be saved into allergy lists)', () => {
    expect(mapIngredientOption({ id: '5', name: 'x' }).id).toBeNull()
    expect(mapIngredientOption({ id: 0, name: 'x' }).id).toBeNull()
    expect(mapIngredientOption(null)).toEqual({ id: null, name: '', isBasicPantry: false })
  })
})

describe('mapReport (contract 8.3)', () => {
  const uuid = '11111111-1111-4111-8111-111111111111'
  it('maps a pending report', () => {
    expect(mapReport({
      id: 8, target_type: 'POST', target_id: 51, target_author_id: uuid, reason: 'Nội dung không phù hợp', status: 'PENDING',
      reporter_id: uuid, resolved_by: null, resolved_at: null, resolution_reason: null, created_at: '2026-12-07T01:00:00.000Z',
    })).toEqual({
      id: 8, targetType: 'POST', targetId: 51, targetAuthorId: uuid, reason: 'Nội dung không phù hợp', status: 'PENDING',
      reporterId: uuid, resolvedBy: null, resolvedAt: null, resolutionReason: null, createdAt: '2026-12-07T01:00:00.000Z',
    })
  })
  it('maps a resolved report', () => {
    expect(mapReport({
      id: 9, target_type: 'COMMENT', target_id: 3, reason: 'Spam', status: 'RESOLVED', reporter_id: uuid,
      resolved_by: '22222222-2222-4222-8222-222222222222', resolved_at: '2026-12-07T02:00:00.000Z', resolution_reason: 'Đã xác minh', created_at: '2026-12-07T01:00:00.000Z',
    })).toMatchObject({ targetType: 'COMMENT', status: 'RESOLVED', resolvedBy: '22222222-2222-4222-8222-222222222222', resolutionReason: 'Đã xác minh' })
  })
  it('does not read the old assumed fields (excerpt, report_count, resolution)', () => {
    const report = mapReport({ id: 1, target_type: 'POST', target_id: 2, reason: 'x', status: 'PENDING', excerpt: 'cũ', report_count: 5, resolution: { reason: 'cũ' } })
    expect(report).not.toHaveProperty('excerpt')
    expect(report).not.toHaveProperty('reportCount')
    expect(report).not.toHaveProperty('resolution')
    expect(report.resolutionReason).toBeNull()
  })
  it('tolerates missing fields', () => {
    expect(mapReport({})).toMatchObject({ id: null, targetType: null, targetId: null, reason: '', status: 'PENDING', reporterId: null, createdAt: null })
  })
})

describe('mapModerationResult', () => {
  it('keeps id and status', () => {
    expect(mapModerationResult({ id: 8, status: 'RESOLVED' })).toEqual({ id: 8, status: 'RESOLVED' })
    expect(mapModerationResult({ id: 'u', status: 'LOCKED' })).toEqual({ id: 'u', status: 'LOCKED' })
    expect(mapModerationResult(null)).toEqual({ id: null, status: null })
  })
})

describe('interaction mappers (BE19 / contract 8.5, 8.7)', () => {
  it('keeps counts as null when the post response has none, and 0 when it says 0', () => {
    expect(mapPostSummary({ ...rawPost })).toMatchObject({ likeCount: null, commentCount: null, shareCount: null, myReaction: undefined })
    expect(mapPostSummary({ ...rawPost, like_count: 0, comment_count: 0, share_count: 0, my_reaction: null }))
      .toMatchObject({ likeCount: 0, commentCount: 0, shareCount: 0, myReaction: null })
    expect(mapPostSummary({ ...rawPost, like_count: -1, comment_count: '3' })).toMatchObject({ likeCount: null, commentCount: null })
    expect(mapPostSummary({ ...rawPost, my_reaction: 'like', like_count: 4 })).toMatchObject({ myReaction: 'like', likeCount: 4 })
  })
  it('maps a reaction result without dislike_count (BE19)', () => {
    expect(mapReactionResult({ my_reaction: 'like', like_count: 3 })).toEqual({ myReaction: 'like', likeCount: 3, dislikeCount: null })
    expect(mapReactionResult({ my_reaction: null, like_count: 0 })).toEqual({ myReaction: null, likeCount: 0, dislikeCount: null })
    expect(mapReactionResult({ my_reaction: 'dislike', like_count: 1, dislike_count: 2 })).toMatchObject({ myReaction: 'dislike', dislikeCount: 2 })
  })
  it('maps a comment with parent_id, defaulting to a root comment', () => {
    const raw = { id: 15, post_id: 51, parent_id: 14, content: 'Hay', author: { id: 'u', display_name: 'Minh' }, created_at: '2026-12-07T01:00:00.000Z' }
    expect(mapComment(raw)).toMatchObject({ id: 15, postId: 51, parentId: 14, content: 'Hay', author: { id: 'u', displayName: 'Minh' }, edited: false })
    expect(mapComment({ ...raw, parent_id: null }).parentId).toBeNull()
    expect(mapComment({ ...raw, parent_id: undefined }).parentId).toBeNull() // BE19 chưa trả parent_id
    expect(mapComment({ ...raw, parent_id: 'x' }).parentId).toBeNull()
  })
  it('maps a share result', () => {
    expect(mapShareResult({ share_count: 2, share_url: 'http://x/posts/1' })).toEqual({ shareCount: 2, shareUrl: 'http://x/posts/1' })
    expect(mapShareResult(null)).toEqual({ shareCount: null, shareUrl: null })
  })
})

describe('draft mappers and edited_at (BE24 / contract 10.8, 10.9)', () => {
  it('maps edited_at on post detail', () => {
    const p = mapPostDetail({ ...rawPost, edited_at: '2026-12-16T05:00:00.000Z' })
    expect(p.editedAt).toBe('2026-12-16T05:00:00.000Z')
  })

  it('maps a draft and draft page', () => {
    const raw = {
      id: 95,
      type: 'RECIPE',
      data: {
        dish_id: 17,
        title: 'Phở bò nháp',
        ingredients: [{ name: 'Xương bò', quantity: 1, unit: 'kg', role: 'PRIMARY' }],
        steps: [{ content: 'Ninh xương' }],
      },
      updated_at: '2026-12-16T05:00:00.000Z',
    }
    const mapped = mapDraft(raw)
    expect(mapped).toEqual({
      id: 95,
      type: 'RECIPE',
      updatedAt: '2026-12-16T05:00:00.000Z',
      data: {
        dishId: 17,
        dishName: null,
        title: 'Phở bò nháp',
        content: '',
        ingredients: [{ ingredientId: null, name: 'Xương bò', quantity: 1, unit: 'kg', toTaste: false, role: 'PRIMARY' }],
        steps: [{ order: 1, content: 'Ninh xương' }],
      },
    })
    expect(mapDraftPage({ data: [raw], meta: { page: 1, limit: 20, total: 1 } }).data).toHaveLength(1)
    expect(mapDraft(null)).toBeNull()
  })

  it('builds a partial { data } body for drafts, omitting unset fields and blank rows', () => {
    expect(toDraftBody({
      dishId: null,
      title: '  Nháp phở  ',
      content: '',
      ingredients: [{ name: '', quantity: null, unit: null, toTaste: false, role: 'SECONDARY' }],
      steps: [{ content: '   ' }],
    })).toEqual({
      data: { title: 'Nháp phở', ingredients: [], steps: [] },
    })

    expect(toDraftBody({
      dishId: '17',
      title: 'Phở bò',
      content: 'Ngon',
      ingredients: [{ name: 'Xương bò', quantity: 1.5, unit: 'kg', toTaste: false, role: 'PRIMARY' }],
      steps: [{ content: 'Ninh xương' }],
    })).toEqual({
      data: {
        dish_id: 17,
        title: 'Phở bò',
        content: 'Ngon',
        ingredients: [{ name: 'Xương bò', quantity: 1.5, unit: 'kg', role: 'PRIMARY' }],
        steps: [{ content: 'Ninh xương' }],
      },
    })
  })
})
