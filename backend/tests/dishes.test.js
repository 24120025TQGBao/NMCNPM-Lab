import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const root = '/api/dishes';

function makeApp(client) {
  return createApp({
    dishesClient: client
  });
}

describe('BE09 - Dish search', () => {

  // TC01: Danh sách món ăn công khai.
  it('GET /api/dishes is public and returns the paginated API envelope', async () => {
    const result = {
      data: [
        {
          id: 17,
          name: 'Phở bò',
          description: null,
          image_url: null
        }
      ],
      total: 1
    };

    const rpc = vi.fn().mockResolvedValue({
      data: result,
      error: null
    });

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(root);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      data: result.data,
      meta: {
        page: 1,
        limit: 20,
        total: 1
      }
    });

    expect(rpc).toHaveBeenCalledTimes(1);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_dishes',
      {
        p_search: null,
        p_page: 1,
        p_limit: 20
      }
    );
  });


  // TC02: Tìm kiếm theo tên và phân trang.
  it('GET /api/dishes applies search and pagination parameters', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        data: [],
        total: 13
      },
      error: null
    });

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(root)
      .query({
        search: 'pho',
        page: 2,
        limit: 5
      });

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      data: [],
      meta: {
        page: 2,
        limit: 5,
        total: 13
      }
    });

    expect(rpc).toHaveBeenCalledTimes(1);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_dishes',
      {
        p_search: 'pho',
        p_page: 2,
        p_limit: 5
      }
    );
  });


  // TC03: Tham số phân trang không hợp lệ.
  it('invalid pagination parameters return contract validation errors without querying Supabase', async () => {
    const rpc = vi.fn();

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(root)
      .query({
        page: 0,
        limit: 51
      });

    expect(response.status).toBe(400);

    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu không hợp lệ',
        details: [
          {
            field: 'page',
            message: 'page phải là số nguyên dương'
          },
          {
            field: 'limit',
            message: 'limit phải từ 1 đến 50'
          }
        ]
      }
    });

    expect(rpc).not.toHaveBeenCalled();
  });


  // TC04: Không tìm thấy món ăn.
  it('no matches return 200 with an empty data array and zero total', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        data: [],
        total: 0
      },
      error: null
    });

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(root)
      .query({
        search: 'not-found'
      });

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0
      }
    });
  });


  // TC05: Tương thích với route tìm kiếm cũ.
  it('legacy search route keeps working with the corrected response envelope', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        data: [],
        total: 0
      },
      error: null
    });

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(`${root}/search`)
      .query({
        q: 'pho'
      });

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0
      }
    });

    expect(rpc).toHaveBeenCalledWith(
      'search_public_dishes',
      expect.objectContaining({
        p_search: 'pho'
      })
    );
  });


  // TC06: Không làm lộ lỗi database.
  it('database errors return a generic 500 response without exposing details', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('relation mon_an does not exist')
    });

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(root);

    expect(response.status).toBe(500);

    expect(response.body.error.code)
      .toBe('INTERNAL_ERROR');

    expect(response.body.error.message)
      .toBe('Lỗi máy chủ');

    expect(JSON.stringify(response.body))
      .not.toContain('mon_an');
  });

});


describe('KAN-297 - Dish category filtering', () => {

  // TC07: Kết hợp nhiều bộ lọc.
  it('category, flavor, time and name are combined before pagination', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        data: [],
        total: 0
      },
      error: null
    });

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(root)
      .query({
        search: 'pho',
        category: 'MON_NUOC',
        flavor: 'CAY',
        max_cook_time: 30,
        page: 2,
        limit: 12
      });

    expect(response.status).toBe(200);

    expect(response.body.meta).toEqual({
      page: 2,
      limit: 12,
      total: 0
    });

    expect(rpc).toHaveBeenCalledTimes(1);

    expect(rpc).toHaveBeenCalledWith(
      'search_catalog_dishes',
      {
        p_search: 'pho',
        p_category: 'MON_NUOC',
        p_tag_codes: [],
        p_flavor: 'CAY',
        p_max_cook_time: 30,
        p_ingredient_ids: [],
        p_page: 2,
        p_limit: 12
      }
    );
  });


  // TC08: Chỉ lọc theo category.
  it('category-only queries use the catalog RPC instead of dropping the filter', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        data: [],
        total: 0
      },
      error: null
    });

    const app = makeApp({ rpc });

    const response = await request(app)
      .get(root)
      .query({
        category: 'SOUP'
      });

    expect(response.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'search_catalog_dishes',
      expect.objectContaining({
        p_category: 'SOUP'
      })
    );
  });


  // TC09: Category không hợp lệ.
  it('invalid category query returns validation errors without querying the database', async () => {
    const rpc = vi.fn();

    const app = makeApp({ rpc });

    const invalidQueries = [
      'category=mon%20nuoc',
      'category=A&category=B',
      `category=${'A'.repeat(101)}`
    ];

    for (const query of invalidQueries) {
      const response = await request(app)
        .get(`${root}?${query}`);

      expect(response.status).toBe(400);

      expect(response.body.error.code)
        .toBe('VALIDATION_ERROR');

      expect(response.body.error.details[0].field)
        .toBe('category');
    }

    expect(rpc).not.toHaveBeenCalled();
  });


  // TC10: Lấy danh sách category từ bảng thuộc tính.
  it('category lookup reads the existing taxonomy, deduplicates codes and ignores other groups', async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        {
          nhom_tt: 'Loại món',
          gia_tri: 'Món nước'
        },
        {
          nhom_tt: 'CATEGORY',
          gia_tri: 'Món nước'
        },
        {
          nhom_tt: 'TYPE',
          gia_tri: 'Soup'
        },
        {
          nhom_tt: 'KHAU_VI',
          gia_tri: 'Cay'
        },
        {
          nhom_tt: 'LOAI_MON',
          gia_tri: null
        }
      ],
      error: null
    });

    const from = vi.fn().mockReturnValue({
      select
    });

    const app = makeApp({ from });

    const response = await request(app)
      .get(`${root}/categories`);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      data: [
        {
          code: 'MON_NUOC',
          name: 'Món nước'
        },
        {
          code: 'SOUP',
          name: 'Soup'
        }
      ]
    });

    expect(from).toHaveBeenCalledWith(
      'thuoc_tinh_mon'
    );

    expect(select).toHaveBeenCalledWith(
      'nhom_tt, gia_tri'
    );
  });

});