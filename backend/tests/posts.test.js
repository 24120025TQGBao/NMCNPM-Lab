import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabaseLib from '../src/lib/supabase.js';
import { hasPrimaryIngredient } from '../src/utils/primaryIngredient.js';
import { postEditTime } from './helpers/edit-time.js';

const AUTH = { Authorization: 'Bearer valid-token' };
const missingPrimaryError = {
  code: 'VALIDATION_ERROR',
  message: 'Công thức phải có ít nhất một nguyên liệu chính',
  details: [{ field: 'ingredients', message: 'Chọn ít nhất một nguyên liệu có role PRIMARY' }]
};

it('requires an explicit PRIMARY regardless of ingredient order', () => {
  expect(hasPrimaryIngredient([])).toBe(false);
  expect(hasPrimaryIngredient([{}, { role: 'SECONDARY' }])).toBe(false);
  expect(hasPrimaryIngredient([{ role: 'SECONDARY' }, { role: 'PRIMARY' }])).toBe(true);
});

const validBody = () => ({
  dish_id: 17,
  title: 'Phở bò nhà làm, nước dùng trong',
  content: 'Công thức phở bò nước trong.',
  ingredients: [
    { ingredient_id: 100, quantity: 500, unit: 'g', role: 'PRIMARY' },
    { name: 'hành tây', quantity: 1, unit: 'củ' },
    { name: 'muối', quantity: null, unit: null }
  ],
  steps: [
    { content: 'Chần xương 5 phút.' },
    { content: 'Hầm xương 3 tiếng.' }
  ]
});

const createdPost = {
  id: 51,
  title: 'Phở bò nhà làm, nước dùng trong',
  content: 'Công thức phở bò nước trong.',
  created_at: '2026-11-11T09:30:00.000Z',
  dish: { id: 17, name: 'Chả trứng' },
  author: { id: 'user-uuid-1234', display_name: 'Minh' },
  ingredients: [
    { ingredient_id: 100, name: 'Gầu bò', quantity: 500, unit: 'g', role: 'PRIMARY' },
    { ingredient_id: 210, name: 'hành tây', quantity: 1, unit: 'củ', role: 'SECONDARY' },
    { ingredient_id: 211, name: 'muối', quantity: null, unit: null, role: 'SECONDARY' }
  ],
  steps: [
    { order: 1, content: 'Chần xương 5 phút.' },
    { order: 2, content: 'Hầm xương 3 tiếng.' }
  ]
};

const fields = res =>
  res.body.error.details.map(d => d.field);

describe('POST /api/posts (BE03)', () => {
  let app;

  function mockAuth() {
    vi.spyOn(supabaseLib, 'getAnonClient').mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-uuid-1234' } },
          error: null
        })
      }
    });
  }

  function mockRpc(result) {
    const rpc = vi.fn().mockResolvedValue(result);
    const from = vi.fn();

    const spy = vi.spyOn(
      supabaseLib,
      'createUserClient'
    ).mockReturnValue({ rpc, from });

    return { rpc, from, spy };
  }

  const send = (body, headers = AUTH) =>
    request(app).post('/api/posts').set(headers).send(body);

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app = createApp();
  });

  describe('Xác thực', () => {
    it('Invalid or expired token cannot create a post', async () => {
      vi.spyOn(supabaseLib, 'getAnonClient').mockReturnValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'expired' }
          })
        }
      });

      const { spy, rpc } = mockRpc({
        data: createdPost,
        error: null
      });

      const res = await send(validBody(), {
        Authorization: 'Bearer expired-token'
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(spy).not.toHaveBeenCalled();
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Không có token trả 401', async () => {
      const { spy } = mockRpc({
        data: createdPost,
        error: null
      });

      const res = await send(validBody(), {});

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('Tạo bài thành công', () => {
    it('Trả 201 và gọi RPC đúng tham số', async () => {
      mockAuth();

      const { rpc } = mockRpc({
        data: createdPost,
        error: null
      });

      const res = await send(validBody());

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ data: createdPost });
      expect(rpc).toHaveBeenCalledTimes(1);

      const [fn, args] = rpc.mock.calls[0];

      expect(fn).toBe('create_post_with_recipe');
      expect(args.p_dish_id).toBe(17);
      expect(args.p_title).toBe(createdPost.title);
      expect(args.p_ingredients).toHaveLength(3);
      expect(args.p_ingredients.map(ingredient => ingredient.role)).toEqual(['PRIMARY', undefined, undefined]);
      expect(args.p_steps).toHaveLength(2);
    });

    it('Bỏ qua author_id và user_id giả mạo', async () => {
      mockAuth();

      const { rpc } = mockRpc({
        data: createdPost,
        error: null
      });

      const res = await send({
        ...validBody(),
        author_id: 'hacker-id',
        user_id: 'hacker-id'
      });

      expect(res.status).toBe(201);
      expect(JSON.stringify(rpc.mock.calls[0]))
        .not.toContain('hacker-id');
    });

    it('Làm sạch thẻ HTML', async () => {
      mockAuth();

      const { rpc } = mockRpc({
        data: createdPost,
        error: null
      });

      const body = validBody();

      body.title = '<b>Phở</b> bò <script>alert(1)</script>';
      body.steps = [
        { content: '<img src=x onerror=alert(1)>Chần xương' }
      ];

      const res = await send(body);

      expect(res.status).toBe(201);

      const args = rpc.mock.calls[0][1];

      expect(args.p_title).toBe('Phở bò alert(1)');
      expect(args.p_steps[0].content).toBe('Chần xương');
    });
  });

  describe('Validation', () => {
    it.each([
      ['all roles are SECONDARY', [{ name: 'Hành', role: 'SECONDARY' }, { name: 'Tiêu', role: 'SECONDARY' }]],
      ['all roles are omitted', [{ name: 'Hành' }, { name: 'Tiêu' }]]
    ])('rejects a recipe when %s before calling the RPC', async (_scenario, ingredients) => {
      mockAuth();
      const { rpc } = mockRpc({ data: createdPost, error: null });
      const res = await send({ ...validBody(), ingredients });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: missingPrimaryError });
      expect(rpc).not.toHaveBeenCalled();
    });

    it.each([
      ['title', { title: ' \t\n ' }],
      ['content', { content: ' \t\n ' }],
      ['ingredients', { ingredients: [] }],
      ['ingredients[0].name', { ingredients: [{ name: ' \t\n ' }] }],
      ['steps', { steps: [] }],
      ['steps[0].content', { steps: [{ content: ' \t\n ' }] }]
    ])('Rejects invalid field %s', async (field, override) => {
      mockAuth();

      const { rpc } = mockRpc({
        data: createdPost,
        error: null
      });

      const res = await send({
        ...validBody(),
        ...override
      });

      expect(res.status).toBe(400);
      expect(fields(res)).toContain(field);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Accepts omitted content and nullable quantities', async () => {
      mockAuth();

      const { rpc } = mockRpc({
        data: createdPost,
        error: null
      });

      const body = validBody();
      delete body.content;

      const res = await send(body);

      expect(res.status).toBe(201);
      expect(rpc.mock.calls[0][1].p_content).toBeNull();
      expect(rpc.mock.calls[0][1].p_ingredients[2].quantity).toBeNull();
    });

    it('Body rỗng thiếu trường bắt buộc', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      const res = await send({});

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');

      expect(fields(res)).toEqual(
        expect.arrayContaining([
          'dish_id', 'title', 'ingredients', 'steps'
        ])
      );

      expect(rpc).not.toHaveBeenCalled();
    });

    it('dish_id không hợp lệ', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      const res = await send({
        ...validBody(),
        dish_id: '11111111-1111-1111-1111-111111111111'
      });

      expect(res.status).toBe(400);
      expect(fields(res)).toContain('dish_id');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Tiêu đề quá ngắn hoặc quá dài', async () => {
      mockAuth();
      mockRpc({ data: null, error: null });

      expect(
        (await send({ ...validBody(), title: 'ab' })).status
      ).toBe(400);

      expect(
        (await send({ ...validBody(), title: 'a'.repeat(151) })).status
      ).toBe(400);
    });

    it('Định lượng không hợp lệ', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      for (const quantity of [-1, 0, 'abc']) {
        const body = validBody();
        body.ingredients[0].quantity = quantity;

        const res = await send(body);

        expect(res.status).toBe(400);
        expect(fields(res)).toContain('ingredients[0].quantity');
      }

      expect(rpc).not.toHaveBeenCalled();
    });

    it('Nguyên liệu thiếu ingredient_id và name', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      const body = validBody();
      body.ingredients = [{ quantity: 1, unit: 'g' }];

      const res = await send(body);

      expect(res.status).toBe(400);
      expect(fields(res)).toContain('ingredients[0].name');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Role không hợp lệ', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      const body = validBody();
      body.ingredients[0].role = 'MAIN';

      const res = await send(body);

      expect(res.status).toBe(400);
      expect(fields(res)).toContain('ingredients[0].role');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Nguyên liệu bị trùng', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      const body = validBody();
      body.ingredients = [{ name: 'Muối' }, { name: 'muối' }];

      const res = await send(body);

      expect(res.status).toBe(400);
      expect(fields(res)).toContain('ingredients[1]');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Vượt giới hạn 50 nguyên liệu và 50 bước', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      const body = validBody();

      body.ingredients = Array.from(
        { length: 51 },
        (_, i) => ({ ingredient_id: i + 1 })
      );

      body.steps = Array.from(
        { length: 51 },
        () => ({ content: 'Bước nấu' })
      );

      const res = await send(body);

      expect(res.status).toBe(400);

      expect(fields(res)).toEqual(
        expect.arrayContaining(['ingredients', 'steps'])
      );

      expect(rpc).not.toHaveBeenCalled();
    });

    it('Bước nấu rỗng', async () => {
      mockAuth();
      const { rpc } = mockRpc({ data: null, error: null });

      const body = validBody();
      body.steps = [{ content: '   ' }];

      const res = await send(body);

      expect(res.status).toBe(400);
      expect(fields(res)).toContain('steps[0].content');
      expect(rpc).not.toHaveBeenCalled();
    });
  });

  describe('Lỗi từ cơ sở dữ liệu (RPC)', () => {
    it('returns the same missing-PRIMARY error when the database rejects the request', async () => {
      mockAuth();
      mockRpc({ data: null, error: { message: 'ERR_PRIMARY_INGREDIENT_REQUIRED' } });
      const res = await send(validBody());
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: missingPrimaryError });
    });

    it('maps an invalid ingredient role from the database to a validation error', async () => {
      mockAuth();
      mockRpc({ data: null, error: { message: 'ERR_INGREDIENT_ROLE_INVALID' } });
      const res = await send(validBody());
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(fields(res)).toEqual(['ingredients']);
    });

    it('Món ăn không tồn tại trả 400 tại trường dish_id', async () => {
      mockAuth();

      mockRpc({
        data: null,
        error: { message: 'ERR_DISH_NOT_FOUND' }
      });

      const res = await send(validBody());

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(fields(res)).toContain('dish_id');
    });

    it('Tài khoản bị khóa trả 403', async () => {
      mockAuth();

      mockRpc({
        data: null,
        error: { message: 'ERR_FORBIDDEN' }
      });

      const res = await send(validBody());

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('Lỗi DB không làm lộ thông tin nội bộ', async () => {
      mockAuth();
      const { rpc, from } = mockRpc({ data: null, error: { code: '23514', message: 'boom: secret sql detail' } });
      const res = await send(validBody());

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('boom');
      expect(console.error).toHaveBeenCalledWith('[POSTS SERVICE ERROR - createPost]', '23514');
      // Toàn bộ việc ghi nằm trong 1 lệnh RPC (1 transaction), backend không ghi lẻ từng bảng
      expect(rpc).toHaveBeenCalledTimes(1);
      expect(from).not.toHaveBeenCalled();
    });
  });
});

// Dữ liệu đọc bài viết đã bổ sung số lượt tương tác.
const listResult = {
  total: 2,
  data: [
    {
      id: 52,
      title: 'Cá kho tộ',
      created_at: '2026-11-11T10:00:00.000Z',
      dish: { id: 18, name: 'Cá kho' },
      author: { id: 'user-uuid-5678', display_name: 'Lan' },
      like_count: 2,
      comment_count: 1,
      share_count: 3
    },
    {
      id: 51,
      title: createdPost.title,
      created_at: createdPost.created_at,
      dish: createdPost.dish,
      author: createdPost.author,
      like_count: 0,
      comment_count: 0,
      share_count: 0
    }
  ]
};

const publicPost = {
  ...createdPost,
  like_count: 2,
  comment_count: 1,
  share_count: 3,
  my_reaction: null
};

describe('GET /api/posts và GET /api/posts/:id (BE04)', () => {
  let app;

  function mockPublicRpc(result) {
    const rpc = vi.fn().mockResolvedValue(result);

    vi.spyOn(supabaseLib, 'getAnonClient')
      .mockReturnValue({ rpc, ...postEditTime() });

    const userClientSpy = vi.spyOn(
      supabaseLib,
      'createUserClient'
    );

    return { rpc, userClientSpy };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app = createApp();
  });

  describe('GET /api/posts', () => {
    it('Trả danh sách có số lượt tương tác', async () => {
      const { rpc, userClientSpy } = mockPublicRpc({
        data: listResult,
        error: null
      });

      const res = await request(app).get('/api/posts');

      expect(res.status).toBe(200);

      // get_public_post(s) không sửa nên backend tự gắn type: RECIPE.
      expect(res.body).toEqual({
        data: listResult.data.map(post => ({ ...post, type: 'RECIPE' })),
        meta: { page: 1, limit: 20, total: 2 }
      });

      expect(res.body.data.map(p => p.id)).toEqual([52, 51]);

      expect(rpc).toHaveBeenCalledWith(
        'get_public_posts',
        { p_page: 1, p_limit: 20 }
      );

      expect(userClientSpy).not.toHaveBeenCalled();
    });

    it('Danh sách rỗng trả 200', async () => {
      mockPublicRpc({
        data: { total: 0, data: [] },
        error: null
      });

      const res = await request(app).get('/api/posts');

      expect(res.status).toBe(200);

      expect(res.body).toEqual({
        data: [],
        meta: { page: 1, limit: 20, total: 0 }
      });
    });

    it('Phân trang đúng', async () => {
      const { rpc } = mockPublicRpc({
        data: { total: 37, data: [] },
        error: null
      });

      const res = await request(app)
        .get('/api/posts?page=2&limit=5');

      expect(res.status).toBe(200);

      expect(res.body.meta).toEqual({
        page: 2,
        limit: 5,
        total: 37
      });

      expect(rpc).toHaveBeenCalledWith(
        'get_public_posts',
        { p_page: 2, p_limit: 5 }
      );
    });

    it('Đúng contract và không lộ thông tin riêng tư', async () => {
      mockPublicRpc({ data: listResult, error: null });

      const res = await request(app).get('/api/posts');

      for (const post of res.body.data) {
        expect(Object.keys(post).sort()).toEqual([
          'author',
          'comment_count',
          'created_at',
          'dish',
          'id',
          'like_count',
          'share_count',
          'title',
          'type'
        ]);

        expect(Object.keys(post.author).sort()).toEqual([
          'display_name',
          'id'
        ]);
      }

      expect(JSON.stringify(res.body))
        .not.toMatch(/email|trang_thai|ma_tac_gia|vai_tro/);
    });

    it.each([
      ['page=0', 'page'],
      ['page=-1', 'page'],
      ['page=abc', 'page'],
      ['page=1000001', 'page'],
      ['limit=0', 'limit'],
      ['limit=51', 'limit'],
      ['limit=100', 'limit'],
      ['limit=abc', 'limit']
    ])('Invalid query %s', async (query, field) => {
      const { rpc } = mockPublicRpc({
        data: listResult,
        error: null
      });

      const res = await request(app)
        .get(`/api/posts?${query}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(fields(res)).toContain(field);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Lỗi RPC trả 500', async () => {
      mockPublicRpc({
        data: null,
        error: { message: 'boom: secret sql detail' }
      });

      const res = await request(app).get('/api/posts');

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('boom');
    });
  });

  describe('GET /api/posts/:id', () => {
    it('Trả chi tiết và số lượt tương tác cho khách', async () => {
      const { rpc, userClientSpy } = mockPublicRpc({
        data: publicPost,
        error: null
      });

      const res = await request(app).get('/api/posts/51');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        data: { ...publicPost, type: 'RECIPE', edited_at: null }
      });

      expect(rpc).toHaveBeenCalledWith(
        'get_public_post',
        { p_id: 51 }
      );

      expect(userClientSpy).not.toHaveBeenCalled();
    });

    it('Có đủ nguyên liệu, nội dung và bước nấu', async () => {
      mockPublicRpc({
        data: publicPost,
        error: null
      });

      const res = await request(app).get('/api/posts/51');
      const post = res.body.data;

      expect(post.content).toBe(createdPost.content);
      expect(post.ingredients).toHaveLength(3);

      expect(Object.keys(post.ingredients[0]).sort()).toEqual([
        'ingredient_id',
        'name',
        'quantity',
        'role',
        'unit'
      ]);

      expect(post.steps.map(s => s.order)).toEqual([1, 2]);

      expect(Object.keys(post.author).sort()).toEqual([
        'display_name',
        'id'
      ]);

      expect(JSON.stringify(res.body))
        .not.toMatch(/email|trang_thai|ma_tac_gia|vai_tro/);
    });

    it('Bài không tồn tại hoặc không công khai trả 404', async () => {
      mockPublicRpc({ data: null, error: null });

      const res = await request(app).get('/api/posts/999999');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it.each([
      'abc',
      '0',
      '-1',
      '1.5',
      '01',
      '11111111-1111-1111-1111-111111111111',
      '1000000000000000'
    ])('Invalid ID %s', async id => {
      const { rpc } = mockPublicRpc({
        data: publicPost,
        error: null
      });

      const res = await request(app).get(`/api/posts/${id}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(fields(res)).toContain('id');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Lỗi RPC trả 500', async () => {
      mockPublicRpc({
        data: null,
        error: { message: 'boom: secret sql detail' }
      });

      const res = await request(app).get('/api/posts/51');

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('boom');
    });
  });
});
