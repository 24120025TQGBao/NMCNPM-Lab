import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';
import { postEditTime } from './helpers/edit-time.js';

const userId = '44444444-4444-4444-4444-444444444444';
const auth = { Authorization: 'Bearer valid-token' };
const review = {
  type: 'REVIEW',
  restaurant_id: 12,
  rating: 5,
  title: 'Phở Hòa vẫn ngon như xưa',
  content: 'Nước dùng ngọt thanh, thịt mềm.'
};
const created = {
  id: 88, type: 'REVIEW', title: review.title, content: review.content, rating: 5, price_paid: 65000,
  restaurant: { id: 12, name: 'Phở Hòa Pasteur' }, dish: { id: 17, name: 'Phở bò' },
  author: { id: userId, display_name: 'Minh' }, created_at: '2026-12-16T05:00:00.000Z', edited_at: null
};

let app;
let userRpc;
let anonRpc;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  anonRpc = vi.fn();
  userRpc = vi.fn();
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
    rpc: anonRpc,
    ...postEditTime(),
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: userId } }, error: null }) }
  });
  vi.spyOn(supabase, 'createUserClient').mockReturnValue({ rpc: userRpc });
  app = createApp();
});

afterEach(() => vi.restoreAllMocks());

const fieldsOf = response => response.body.error.details.map(detail => detail.field);

describe('BE23 — POST /api/posts với type = REVIEW', () => {
  const post = body => request(app).post('/api/posts').set(auth).send(body);

  it('tạo bài đánh giá qua RPC, người đăng lấy từ token, trả 201', async () => {
    userRpc.mockResolvedValue({ data: created, error: null });
    const response = await post({
      ...review, dish_id: 17, price_paid: 65000, user_id: 'fake', author_id: 'fake'
    });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ data: created });
    expect(supabase.createUserClient).toHaveBeenCalledWith('valid-token');
    expect(userRpc).toHaveBeenCalledWith('create_review_post', {
      p_restaurant_id: 12, p_rating: 5, p_title: review.title, p_content: review.content,
      p_dish_id: 17, p_price_paid: 65000
    });
  });

  it('món và giá là tùy chọn, null thành NULL', async () => {
    userRpc.mockResolvedValue({ data: created, error: null });
    await post({ ...review, dish_id: null, price_paid: null });
    expect(userRpc.mock.calls[0][1]).toMatchObject({ p_dish_id: null, p_price_paid: null });
    userRpc.mockClear();
    await post(review);
    expect(userRpc.mock.calls[0][1]).toMatchObject({ p_dish_id: null, p_price_paid: null });
  });

  it('làm sạch HTML trong tiêu đề và nội dung', async () => {
    userRpc.mockResolvedValue({ data: created, error: null });
    await post({ ...review, title: ' <b>Ngon tuyệt</b> ', content: ' <i>Rất ngon</i> ' });
    expect(userRpc.mock.calls[0][1]).toMatchObject({ p_title: 'Ngon tuyệt', p_content: 'Rất ngon' });
  });

  it.each([
    ['restaurant_id', { restaurant_id: undefined }],
    ['restaurant_id', { restaurant_id: 0 }],
    ['restaurant_id', { restaurant_id: '12' }],
    ['rating', { rating: undefined }],
    ['rating', { rating: 0 }],
    ['rating', { rating: 6 }],
    ['rating', { rating: 4.5 }],
    ['rating', { rating: '5' }],
    ['rating', { rating: null }],
    ['title', { title: undefined }],
    ['title', { title: 'ab' }],
    ['title', { title: 'a'.repeat(151) }],
    ['content', { content: undefined }],
    ['content', { content: '<br>' }],
    ['content', { content: 'a'.repeat(2001) }],
    ['dish_id', { dish_id: -1 }],
    ['price_paid', { price_paid: -1 }],
    ['price_paid', { price_paid: 0.001 }],
    ['price_paid', { price_paid: 1e10 }],
    ['price_paid', { price_paid: '65000' }],
    ['ingredients', { ingredients: [] }],
    ['ingredients', { ingredients: null }],
    ['steps', { steps: [{ content: 'x' }] }]
  ])('trả 400 tại %s', async (field, override) => {
    const response = await post({ ...review, ...override });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(fieldsOf(response)).toContain(field);
    expect(userRpc).not.toHaveBeenCalled();
  });

  it.each([5, 1, 'ALL', 'review', null, 7])('type %j không hợp lệ trả 400 tại type', async type => {
    const response = await post({ ...review, type });
    expect(response.status).toBe(400);
    expect(fieldsOf(response)).toContain('type');
  });

  it('không có token trả 401 và không gọi DB', async () => {
    const response = await request(app).post('/api/posts').send(review);
    expect(response.status).toBe(401);
    expect(userRpc).not.toHaveBeenCalled();
  });

  it.each([
    ['ERR_RESTAURANT_NOT_FOUND', 400, 'restaurant_id'],
    ['ERR_DISH_NOT_FOUND', 400, 'dish_id'],
    ['ERR_RATING_INVALID', 400, 'rating']
  ])('RPC báo %s trả %s tại %s', async (message, status, field) => {
    userRpc.mockResolvedValue({ data: null, error: { message } });
    const response = await post(review);
    expect(response.status).toBe(status);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(fieldsOf(response)).toEqual([field]);
  });

  it.each([
    ['ERR_FORBIDDEN', 403, 'FORBIDDEN'],
    ['ERR_UNAUTHORIZED', 401, 'UNAUTHORIZED']
  ])('RPC báo %s trả %s', async (message, status, code) => {
    userRpc.mockResolvedValue({ data: null, error: { message } });
    const response = await post(review);
    expect(response.status).toBe(status);
    expect(response.body.error.code).toBe(code);
  });

  it('lỗi DB không lộ chi tiết', async () => {
    userRpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'secret table detail' } });
    const response = await post(review);
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('secret');
  });

  it('không gửi type thì vẫn là RECIPE: validation công thức, không gọi create_review_post', async () => {
    const response = await post({ restaurant_id: 12, rating: 5, title: 'Tiêu đề', content: 'Nội dung' });
    expect(response.status).toBe(400);
    expect(fieldsOf(response)).toEqual(expect.arrayContaining(['dish_id', 'ingredients', 'steps']));
    expect(userRpc).not.toHaveBeenCalled();
  });

  it('type = RECIPE tường minh giữ nguyên đường cũ', async () => {
    userRpc.mockResolvedValue({ data: { id: 51 }, error: null });
    const response = await post({
      type: 'RECIPE', dish_id: 17, title: 'Phở bò nhà làm', content: 'Nội dung',
      ingredients: [{ ingredient_id: 100, quantity: 500, unit: 'g', role: 'PRIMARY' }],
      steps: [{ content: 'Chần xương.' }]
    });
    expect(response.status).toBe(201);
    expect(userRpc.mock.calls[0][0]).toBe('create_post_with_recipe');
  });
});

describe('BE23 — GET /api/posts?type=REVIEW', () => {
  const feed = { total: 31, summary: null, data: [{ id: 88, rating: 5, restaurant: { id: 12, name: 'Phở Hòa' } }] };

  it('lấy bảng tin đánh giá của mọi quán ACTIVE, đổi page thành offset', async () => {
    anonRpc.mockResolvedValue({ data: feed, error: null });
    const response = await request(app).get('/api/posts').query({ type: 'REVIEW', page: 3, limit: 10 });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: feed.data, meta: { page: 3, limit: 10, total: 31 } });
    expect(anonRpc).toHaveBeenCalledWith('get_public_reviews', { p_restaurant_id: null, p_limit: 10, p_offset: 20 });
  });

  it('mặc định RECIPE giữ nguyên RPC cũ', async () => {
    anonRpc.mockResolvedValue({ data: { total: 0, data: [] }, error: null });
    await request(app).get('/api/posts');
    expect(anonRpc).toHaveBeenCalledWith('get_public_posts', { p_page: 1, p_limit: 20 });
    anonRpc.mockClear();
    await request(app).get('/api/posts').query({ type: 'RECIPE' });
    expect(anonRpc).toHaveBeenCalledWith('get_public_posts', { p_page: 1, p_limit: 20 });
  });

  it.each(['ALL', 'review', ''])('type=%s trả 400', async type => {
    const response = await request(app).get('/api/posts').query({ type });
    expect(response.status).toBe(400);
    expect(fieldsOf(response)).toContain('type');
    expect(anonRpc).not.toHaveBeenCalled();
  });

  it('lỗi RPC trả 500', async () => {
    anonRpc.mockResolvedValue({ data: null, error: { code: 'XX000' } });
    const response = await request(app).get('/api/posts').query({ type: 'REVIEW' });
    expect(response.status).toBe(500);
  });
});

describe('BE23 — GET /api/posts/:id trả cả bài REVIEW', () => {
  it('RECIPE vẫn đi đường cũ, không gọi get_public_review', async () => {
    anonRpc.mockResolvedValue({ data: { id: 5, title: 'Phở' }, error: null });
    const response = await request(app).get('/api/posts/5');
    expect(response.body.data).toEqual({ id: 5, title: 'Phở', type: 'RECIPE', edited_at: null });
    expect(anonRpc.mock.calls.map(call => call[0])).toEqual(['get_public_post']);
  });

  describe('RECIPE trả type và edited_at (sua_luc)', () => {
    const recipe = { id: 5, title: 'Phở', like_count: 1 };
    const readWith = edit => {
      const client = { rpc: anonRpc, ...postEditTime(edit) };
      supabase.getAnonClient.mockReturnValue(client);
      return client;
    };

    it('bài đã sửa trả edited_at là sua_luc', async () => {
      anonRpc.mockResolvedValue({ data: recipe, error: null });
      const client = readWith({ data: { sua_luc: '2026-12-17T08:00:00.000Z' }, error: null });
      const response = await request(app).get('/api/posts/5');
      expect(response.status).toBe(200);
      expect(response.body.data).toEqual({ ...recipe, type: 'RECIPE', edited_at: '2026-12-17T08:00:00.000Z' });
      expect(client.from).toHaveBeenCalledWith('bai_dang');
      expect(client.editQuery.select).toHaveBeenCalledWith('sua_luc');
      expect(client.editQuery.eq).toHaveBeenCalledWith('ma_bai', 5);
    });

    it('bài chưa sửa trả edited_at null', async () => {
      anonRpc.mockResolvedValue({ data: recipe, error: null });
      readWith({ data: { sua_luc: null }, error: null });
      const response = await request(app).get('/api/posts/5');
      expect(response.body.data.edited_at).toBeNull();
    });

    it('có token thì đọc sua_luc bằng client của người gọi', async () => {
      userRpc.mockResolvedValue({ data: recipe, error: null });
      const client = { rpc: userRpc, ...postEditTime({ data: { sua_luc: '2026-12-17T08:00:00.000Z' }, error: null }) };
      supabase.createUserClient.mockReturnValue(client);
      const response = await request(app).get('/api/posts/5').set(auth);
      expect(response.body.data.edited_at).toBe('2026-12-17T08:00:00.000Z');
      expect(client.from).toHaveBeenCalledWith('bai_dang');
    });

    it('lỗi đọc sua_luc trả 500, không trả edited_at null sai', async () => {
      anonRpc.mockResolvedValue({ data: recipe, error: null });
      readWith({ data: null, error: { code: 'XX000', message: 'secret' } });
      const response = await request(app).get('/api/posts/5');
      expect(response.status).toBe(500);
      expect(JSON.stringify(response.body)).not.toContain('secret');
    });

    it('bài vừa bị ẩn hoặc xóa giữa hai lần đọc (không còn đọc được sua_luc) trả 404', async () => {
      anonRpc.mockResolvedValue({ data: recipe, error: null });
      readWith({ data: null, error: null });
      expect((await request(app).get('/api/posts/5')).status).toBe(404);
    });

    it('bài REVIEW không đọc thêm sua_luc (RPC đã trả edited_at)', async () => {
      anonRpc.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: created, error: null });
      const client = readWith();
      const response = await request(app).get('/api/posts/88');
      expect(response.body.data).toEqual(created);
      expect(client.from).not.toHaveBeenCalled();
    });

    it('danh sách RECIPE gắn type, danh sách REVIEW giữ nguyên', async () => {
      anonRpc.mockResolvedValueOnce({ data: { total: 1, data: [{ id: 5 }] }, error: null });
      expect((await request(app).get('/api/posts')).body.data).toEqual([{ id: 5, type: 'RECIPE' }]);
      anonRpc.mockResolvedValueOnce({ data: { total: 1, data: [{ id: 88, type: 'REVIEW' }] }, error: null });
      expect((await request(app).get('/api/posts?type=REVIEW')).body.data).toEqual([{ id: 88, type: 'REVIEW' }]);
    });
  });

  it('không phải RECIPE thì thử get_public_review', async () => {
    anonRpc.mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: created, error: null });
    const response = await request(app).get('/api/posts/88');
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(created);
    expect(anonRpc.mock.calls).toEqual([
      ['get_public_post', { p_id: 88 }],
      ['get_public_review', { p_post_id: 88 }]
    ]);
    expect(response.headers['cache-control']).toBe('private, no-store');
  });

  it('có token thì dùng client của người gọi để đọc my_reaction cho bài REVIEW', async () => {
    userRpc.mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { ...created, my_reaction: 'like' }, error: null });
    const response = await request(app).get('/api/posts/88').set(auth);
    expect(response.body.data.my_reaction).toBe('like');
    expect(supabase.createUserClient).toHaveBeenCalledWith('valid-token');
  });

  it('không có ở cả hai RPC trả 404', async () => {
    anonRpc.mockResolvedValue({ data: null, error: null });
    const response = await request(app).get('/api/posts/99');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('lỗi ở get_public_review trả 500', async () => {
    anonRpc.mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: { code: 'XX000' } });
    expect((await request(app).get('/api/posts/88')).status).toBe(500);
  });
});

describe('BE23 — GET /api/restaurants/:id/reviews', () => {
  const body = {
    total: 18,
    summary: { average: 4.3, count: 18, distribution: { 1: 0, 2: 1, 3: 2, 4: 6, 5: 9 } },
    data: [{ id: 88, rating: 5 }]
  };

  it('công khai, trả data, meta và summary từ RPC', async () => {
    anonRpc.mockResolvedValue({ data: body, error: null });
    const response = await request(app).get('/api/restaurants/12/reviews').query({ page: 2, limit: 5 });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: body.data, meta: { page: 2, limit: 5, total: 18 }, summary: body.summary
    });
    expect(anonRpc).toHaveBeenCalledWith('get_public_reviews', { p_restaurant_id: 12, p_limit: 5, p_offset: 5 });
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it('dùng restaurantsClient được truyền vào', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: body, error: null }) };
    const response = await request(createApp({ restaurantsClient: client })).get('/api/restaurants/12/reviews');
    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith('get_public_reviews', { p_restaurant_id: 12, p_limit: 20, p_offset: 0 });
  });

  it('quán không ACTIVE hoặc không tồn tại (RPC trả null) trả 404', async () => {
    anonRpc.mockResolvedValue({ data: null, error: null });
    const response = await request(app).get('/api/restaurants/12/reviews');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('chưa có đánh giá: summary rỗng, data rỗng', async () => {
    const empty = { total: 0, summary: { average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }, data: [] };
    anonRpc.mockResolvedValue({ data: empty, error: null });
    const response = await request(app).get('/api/restaurants/12/reviews');
    expect(response.body).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0 }, summary: empty.summary });
  });

  it('lỗi RPC trả 500 không lộ chi tiết', async () => {
    anonRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'secret' } });
    const response = await request(app).get('/api/restaurants/12/reviews');
    expect(response.status).toBe(500);
    expect(JSON.stringify(response.body)).not.toContain('secret');
  });
});
