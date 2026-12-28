import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const token = { Authorization: 'Bearer member-token' };
const path = '/api/posts/51';
const recipe = {
  dish_id: 17, title: 'Phở bò', content: 'Phở bò nhà làm',
  ingredients: [{ ingredient_id: 1, role: 'PRIMARY' }],
  steps: [{ content: 'Nấu nước dùng' }]
};
const review = {
  type: 'REVIEW', restaurant_id: 9, rating: 4, title: 'Phở ngon', content: 'Nước dùng ngon.'
};
const editedAt = '2026-12-15T05:00:00.000Z';

// Tách truy vấn đọc và ghi để mô phỏng thay đổi trạng thái giữa hai request.
function query(data) {
  return {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error: null })
  };
}

let app, post, profile, write, rpc;

beforeEach(() => {
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: owner } } }) }
  });
  profile = query({ ma_nd: owner, trang_thai: 'ACTIVE' });
  post = query({ ma_tac_gia: owner, trang_thai: 'PUBLIC', loai_bai: 'RECIPE', cong_thuc: { ma_mon: 17 } });
  write = query({ ma_bai: 51 });
  post.update = vi.fn(() => write);
  const tables = { nguoi_dung: profile, bai_dang: post };
  rpc = vi.fn();
  vi.spyOn(supabase, 'createUserClient').mockReturnValue({ from: table => tables[table], rpc });
  app = request(createApp());
});

afterEach(() => vi.restoreAllMocks());

const put = body => app.put(path).set(token).send(body);
const remove = () => app.delete(path).set(token);

function invalid(response, field) {
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe('VALIDATION_ERROR');
  expect(response.body.error.details.map(item => item.field)).toContain(field);
}

describe.each(['put', 'delete'])('%s /api/posts/:id', method => {
  const send = () => method === 'put' ? put(recipe) : remove();

  it('requires a token', async () => {
    await app[method](path).expect(401);
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it('rejects an invalid post ID before calling the database', async () => {
    invalid(await app[method]('/api/posts/abc').set(token), 'id');
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it.each([
    [null, 409, 'PROFILE_NOT_FOUND'],
    [{ trang_thai: 'LOCKED' }, 403, 'FORBIDDEN']
  ])('checks account %j before reading the post', async (data, status, code) => {
    profile.maybeSingle.mockResolvedValue({ data });
    expect(await send()).toMatchObject({ status, body: { error: { code } } });
    expect(post.select).not.toHaveBeenCalled();
  });

  it.each([
    [null, 404, 'NOT_FOUND'],
    [{ trang_thai: 'PUBLIC', ma_tac_gia: other }, 403, 'NOT_POST_OWNER'],
    [{ trang_thai: 'HIDDEN', ma_tac_gia: owner }, 409, 'POST_NOT_EDITABLE'],
    [{ trang_thai: 'HIDDEN', ma_tac_gia: other }, 404, 'NOT_FOUND'],
    [{ trang_thai: 'DELETED', ma_tac_gia: owner }, 404, 'NOT_FOUND'],
    [{ trang_thai: 'DELETED', ma_tac_gia: other }, 404, 'NOT_FOUND'],
    [{ trang_thai: 'DRAFT', ma_tac_gia: owner }, 404, 'NOT_FOUND']
  ])('rejects %j without writing', async (data, status, code) => {
    post.maybeSingle.mockResolvedValue({ data });
    expect(await send()).toMatchObject({ status, body: { error: { code } } });
    expect(post.update).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('PUT RECIPE', () => {
  it('uses one authenticated RPC, ignores supplied identity and returns the edited detail', async () => {
    const data = { id: 51, type: 'RECIPE', title: recipe.title, edited_at: editedAt, like_count: 3 };
    rpc.mockResolvedValue({ data });
    const response = await put({
      ...recipe, title: ' <b>Phở bò</b> ', author_id: other, owner_id: other, user_id: other
    });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data });
    expect(supabase.createUserClient).toHaveBeenCalledWith('member-token');
    expect(profile.eq).toHaveBeenCalledWith('ma_nd', owner);
    expect(post.eq).toHaveBeenCalledWith('ma_bai', 51);
    expect(post.update).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledExactlyOnceWith('update_post_with_recipe', {
      p_post_id: 51, p_dish_id: 17, p_title: recipe.title, p_content: recipe.content,
      p_ingredients: recipe.ingredients, p_steps: recipe.steps
    });
  });

  it.each([
    ['type', { type: 'REVIEW' }],
    ['dish_id', { dish_id: 18 }],
    ['ingredients', { ingredients: [{ name: 'Hành', role: 'SECONDARY' }] }],
    ['steps', { steps: [] }],
    ['title', { title: '  ' }]
  ])('rejects invalid %s before the RPC', async (field, changes) => {
    invalid(await put({ ...recipe, ...changes }), field);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['ERR_POST_NOT_FOUND', 404, 'NOT_FOUND'],
    ['ERR_NOT_OWNER', 403, 'NOT_POST_OWNER'],
    ['ERR_NOT_EDITABLE', 409, 'POST_NOT_EDITABLE'],
    ['ERR_DISH_CHANGED', 400, 'VALIDATION_ERROR'],
    ['ERR_VALIDATION', 400, 'VALIDATION_ERROR'],
    ['ERR_PRIMARY_INGREDIENT_REQUIRED', 400, 'VALIDATION_ERROR'],
    ['ERR_INGREDIENT_DUPLICATE', 400, 'VALIDATION_ERROR']
  ])('maps %s returned under lock', async (message, status, code) => {
    rpc.mockResolvedValue({ error: { message } });
    expect(await put({ ...recipe, type: 'RECIPE' })).toMatchObject({ status, body: { error: { code } } });
  });

  it('returns a distinct 409 message when another post uses the recipe', async () => {
    rpc.mockResolvedValue({ error: { message: 'ERR_RECIPE_SHARED' } });
    const response = await put(recipe);
    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'POST_NOT_EDITABLE',
      message: 'Công thức này đang được bài viết khác sử dụng, không sửa được'
    });
    expect(post.update).not.toHaveBeenCalled();
  });

  it('logs only the error code on unexpected RPC failure', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    rpc.mockResolvedValue({ error: { code: 'XX000', message: 'private SQL' } });
    const response = await put(recipe);
    expect(response.status).toBe(500);
    expect(response.text).not.toContain('private SQL');
    expect(log).toHaveBeenCalledWith('[POSTS SERVICE ERROR - updatePost]', 'XX000');
  });
});

describe('PUT REVIEW theo contract 10.6', () => {
  // RPC trả bài theo đúng cấu trúc get_public_review, tức cấu trúc của GET.
  const data = {
    id: 51, type: 'REVIEW', title: review.title, rating: 4, edited_at: editedAt,
    like_count: 2, comment_count: 1, share_count: 1, my_reaction: 'like'
  };

  beforeEach(() => {
    post.maybeSingle.mockResolvedValue({ data: { ma_tac_gia: owner, trang_thai: 'PUBLIC', loai_bai: 'REVIEW' } });
    rpc.mockResolvedValue({ data, error: null });
  });

  it('uses one authenticated RPC, ignores supplied identity and returns its result', async () => {
    const response = await put({ ...review, dish_id: 17, price_paid: 45000.25, author_id: other });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data });
    expect(supabase.createUserClient).toHaveBeenLastCalledWith('member-token');
    expect(rpc).toHaveBeenCalledExactlyOnceWith('update_review_post', {
      p_post_id: 51, p_restaurant_id: 9, p_rating: 4, p_title: review.title, p_content: review.content,
      p_dish_id: 17, p_price_paid: 45000.25
    });
    expect(post.update).not.toHaveBeenCalled();
  });

  it.each([
    ['null', { dish_id: null, price_paid: null }],
    ['omitted', { type: undefined }]
  ])('sends null when dish_id and price_paid are %s, using the stored type', async (_label, changes) => {
    await put({ ...review, ...changes }).expect(200);
    expect(rpc).toHaveBeenCalledWith('update_review_post',
      expect.objectContaining({ p_dish_id: null, p_price_paid: null }));
  });

  it.each([
    ['type', 'RECIPE'], ['rating', 0], ['rating', 6], ['rating', 4.5],
    ['rating', undefined], ['price_paid', 1e10], ['price_paid', 0.001],
    ['steps', []], ['ingredients', []]
  ])('rejects %s = %j', async (field, value) => {
    invalid(await put({ ...review, [field]: value }), field);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['ERR_RESTAURANT_NOT_FOUND', 'restaurant_id', 'Quán không tồn tại hoặc không hoạt động'],
    ['ERR_DISH_NOT_FOUND', 'dish_id', 'Món ăn không tồn tại hoặc không hoạt động'],
    ['ERR_RATING_INVALID', 'rating', 'Số sao (rating) phải là số nguyên từ 1 đến 5']
  ])('maps %s to 400 on %s', async (error, field, message) => {
    rpc.mockResolvedValue({ error: { message: error } });
    const response = await put(review);
    invalid(response, field);
    expect(response.body.error.details).toEqual([{ field, message }]);
  });

  it.each([
    ['ERR_UNAUTHORIZED', 401, 'UNAUTHORIZED'],
    ['ERR_FORBIDDEN', 403, 'FORBIDDEN'],
    ['ERR_NOT_OWNER', 403, 'NOT_POST_OWNER'],
    ['ERR_POST_NOT_FOUND', 404, 'NOT_FOUND'],
    ['ERR_NOT_EDITABLE', 409, 'POST_NOT_EDITABLE'],
    ['ERR_VALIDATION', 400, 'VALIDATION_ERROR']
  ])('maps %s returned under lock', async (message, status, code) => {
    rpc.mockResolvedValue({ error: { message } });
    expect(await put(review)).toMatchObject({ status, body: { error: { code } } });
  });

  it('logs only the error code on unexpected RPC failure', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    rpc.mockResolvedValue({ error: { code: 'XX000', message: 'private SQL' } });
    const response = await put(review);
    expect(response.status).toBe(500);
    expect(response.text).not.toContain('private SQL');
    expect(log).toHaveBeenCalledWith('[POSTS SERVICE ERROR - updatePost]', 'XX000');
  });
});

it('soft deletes once, then returns 404 on the second request', async () => {
  const first = await remove();
  expect(first.status).toBe(204);
  expect(first.text).toBe('');
  expect(post.update).toHaveBeenCalledWith({ trang_thai: 'DELETED' });
  expect(write.eq.mock.calls).toEqual([
    ['ma_bai', 51], ['ma_tac_gia', owner], ['loai_bai', 'RECIPE'], ['trang_thai', 'PUBLIC']
  ]);
  post.maybeSingle.mockResolvedValue({ data: { ma_tac_gia: owner, trang_thai: 'DELETED' } });
  await remove().expect(404);
  expect(post.update).toHaveBeenCalledTimes(1);
});

it.each([['DELETED', 404], ['HIDDEN', 409]])('handles %s between read and delete', async (state, status) => {
  post.maybeSingle.mockResolvedValueOnce({ data: { ma_tac_gia: owner, trang_thai: 'PUBLIC', loai_bai: 'REVIEW' } })
    .mockResolvedValueOnce({ data: { ma_tac_gia: owner, trang_thai: state } });
  write.maybeSingle.mockResolvedValue({ data: null });
  await remove().expect(status);
  expect(write.eq).toHaveBeenCalledWith('loai_bai', 'REVIEW');
});

it('returns 413 for the whole JSON body above 100 KB before calling Supabase', async () => {
  const response = await put({ content: 'a'.repeat(100 * 1024) });
  expect(response.status).toBe(413);
  expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  expect(supabase.getAnonClient).not.toHaveBeenCalled();
});
