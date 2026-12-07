import { describe, expect, it } from 'vitest'
import { mapComment, mapReactionResult, mapShareResult, mapDish, mapDishList, mapPostDetail, mapPostPage, mapPostSummary, toCreatePostBody } from './mappers'

describe('mapDish', () => {
  it('maps the DB-column shape returned by main', () => {
    expect(mapDish({ ma_mon: 'a1', ten_mon: 'Phở bò', mo_ta_ngan: 'Mô tả', hinh_anh: 'http://x/y.png' }))
      .toEqual({ id: 'a1', name: 'Phở bò', description: 'Mô tả', imageUrl: 'http://x/y.png', cookTimeMinutes: null })
  })
  it('maps the contract shape { id, name }', () => {
    expect(mapDish({ id: 7, name: 'Cơm tấm', cook_time_minutes: 60 })).toEqual({ id: 7, name: 'Cơm tấm', description: '', imageUrl: null, cookTimeMinutes: 60 })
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
