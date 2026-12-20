import {
  describe,
  expect,
  it,
  vi,
  beforeEach
} from 'vitest';

import request from 'supertest';
import { createApp } from '../src/app.js';

const root = '/api/restaurants';

const restaurant = {
  id: 12,
  name: 'Phở Mây Sớm',
  address: 'Quận 1, TP.HCM',
  rating: {
    average: 4.3,
    count: 3
  }
};

let rpc;
let app;

beforeEach(() => {
  rpc = vi.fn();

  app = createApp({
    restaurantsClient: { rpc }
  });
});

describe('BE22 - Restaurant search (S49)', () => {

  // TC01: Không truyền q.
  it('returns restaurants without search query', async () => {
    rpc.mockResolvedValue({
      data: {
        data: [restaurant],
        total: 1
      },
      error: null
    });

    const response = await request(app)
      .get(root);

    expect(response.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_restaurants',
      {
        p_dish_id: null,
        p_q: null,
        p_lat: null,
        p_lng: null,
        p_radius_m: null,
        p_price_min: null,
        p_price_max: null,
        p_page: 1,
        p_limit: 20
      }
    );

    expect(response.body.data).toEqual([
      restaurant
    ]);

    expect(response.body.meta.total).toBe(1);
  });


  // TC02: Tìm kiếm theo tên.
  it('passes search query to RPC', async () => {
    rpc.mockResolvedValue({
      data: {
        data: [restaurant],
        total: 1
      },
      error: null
    });

    const response = await request(app)
      .get(root)
      .query({ q: 'pho may som' });

    expect(response.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_restaurants',
      expect.objectContaining({
        p_q: 'pho may som'
      })
    );

    expect(response.body.data).toEqual([
      restaurant
    ]);

    expect(response.body.meta.total).toBe(1);
  });


  // TC03: Trim từ khóa.
  it('trims search query', async () => {
    rpc.mockResolvedValue({
      data: {
        data: [restaurant],
        total: 1
      },
      error: null
    });

    const response = await request(app)
      .get(root)
      .query({ q: '  PHỞ MÂY SỚM  ' });

    expect(response.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_restaurants',
      expect.objectContaining({
        p_q: 'PHỞ MÂY SỚM'
      })
    );
  });


  // TC04: Kết hợp tên quán và món ăn.
  it('combines search query with dish filter', async () => {
    rpc.mockResolvedValue({
      data: {
        data: [restaurant],
        total: 1
      },
      error: null
    });

    const response = await request(app)
      .get(root)
      .query({
        q: 'pho may som',
        dish_id: 5
      });

    expect(response.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_restaurants',
      expect.objectContaining({
        p_q: 'pho may som',
        p_dish_id: 5
      })
    );

    expect(response.body.meta.total).toBe(1);
  });


  // TC05: Không tìm thấy quán.
  it('returns empty list when no restaurant matches', async () => {
    rpc.mockResolvedValue({
      data: {
        data: [],
        total: 0
      },
      error: null
    });

    const response = await request(app)
      .get(root)
      .query({ q: 'xyzabc123' });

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


  // TC06: Từ khóa không hợp lệ.
  it.each([
    '',
    'a',
    '   ',
    ' a '
  ])('rejects invalid query "%s"', async q => {
    const response = await request(app)
      .get(root)
      .query({ q });

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('VALIDATION_ERROR');

    expect(response.body.error.details)
      .toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'q'
          })
        ])
      );

    expect(rpc).not.toHaveBeenCalled();
  });

});


describe('BE22 - Restaurant ratings (S43)', () => {

  // TC07: Rating trong danh sách quán.
  it('returns rating from list RPC', async () => {
    rpc.mockResolvedValue({
      data: {
        data: [restaurant],
        total: 1
      },
      error: null
    });

    const response = await request(app)
      .get(root);

    expect(response.status).toBe(200);

    expect(response.body.data[0].rating)
      .toEqual({
        average: 4.3,
        count: 3
      });
  });


  // TC08: Rating trong chi tiết quán.
  it('returns rating from detail RPC', async () => {
    rpc.mockResolvedValue({
      data: {
        ...restaurant,
        menu: []
      },
      error: null
    });

    const response = await request(app)
      .get(`${root}/12`);

    expect(response.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'get_public_restaurant',
      { p_id: 12 }
    );

    expect(response.body.data.rating)
      .toEqual({
        average: 4.3,
        count: 3
      });
  });


  // TC09: Quán chưa có đánh giá có điểm.
  it('returns null average and zero count', async () => {
    rpc.mockResolvedValue({
      data: {
        ...restaurant,
        rating: {
          average: null,
          count: 0
        },
        menu: []
      },
      error: null
    });

    const response = await request(app)
      .get(`${root}/12`);

    expect(response.status).toBe(200);

    expect(response.body.data.rating)
      .toEqual({
        average: null,
        count: 0
      });
  });

});