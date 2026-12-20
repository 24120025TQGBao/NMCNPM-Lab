import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach
} from 'vitest';

import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabaseLib from '../src/lib/supabase.js';

describe('GET /api/posts/search (BE25)', () => {
  let app;
  let rpc;

  const endpoint = '/api/posts/search';

  const post = {
    id: 1,
    type: 'RECIPE',
    title: 'Phở bò nhà làm',
    content: 'Công thức nấu phở bò',
    dish: {
      id: 17,
      name: 'Phở bò'
    },
    restaurant: null,
    author: {
      id: 'user-1',
      display_name: 'Minh'
    },
    like_count: 2,
    comment_count: 1,
    share_count: 0
  };

  beforeEach(() => {
    vi.restoreAllMocks();

    rpc = vi.fn().mockResolvedValue({
      data: {
        data: [post],
        total: 1
      },
      error: null
    });

    vi.spyOn(supabaseLib, 'getAnonClient')
      .mockReturnValue({ rpc });

    app = createApp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 200 without authentication', async () => {
    const res = await request(app)
      .get(endpoint)
      .query({ q: 'pho bo' });

    expect(res.status).toBe(200);

    expect(res.body).toEqual({
      data: [post],
      meta: {
        page: 1,
        limit: 20,
        total: 1
      }
    });
  });

  it('calls the correct RPC with default parameters', async () => {
    await request(app)
      .get(endpoint)
      .query({ q: 'pho bo' });

    expect(rpc).toHaveBeenCalledExactlyOnceWith(
      'search_public_posts',
      {
        p_q: 'pho bo',
        p_type: 'RECIPE',
        p_page: 1,
        p_limit: 20
      }
    );
  });

  it('passes REVIEW and pagination parameters', async () => {
    const res = await request(app)
      .get(endpoint)
      .query({
        q: 'pho hoa',
        type: 'REVIEW',
        page: 2,
        limit: 5
      });

    expect(res.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_posts',
      {
        p_q: 'pho hoa',
        p_type: 'REVIEW',
        p_page: 2,
        p_limit: 5
      }
    );

    expect(res.body.meta).toEqual({
      page: 2,
      limit: 5,
      total: 1
    });
  });

  it('trims the search keyword', async () => {
    const res = await request(app)
      .get(endpoint)
      .query({ q: '  Phở bò  ' });

    expect(res.status).toBe(200);

    expect(rpc).toHaveBeenCalledWith(
      'search_public_posts',
      expect.objectContaining({
        p_q: 'Phở bò'
      })
    );
  });

  it('returns 200 with an empty array when no posts match', async () => {
    rpc.mockResolvedValue({
      data: {
        data: [],
        total: 0
      },
      error: null
    });

    const res = await request(app)
      .get(endpoint)
      .query({ q: 'xyzxyz' });

    expect(res.status).toBe(200);

    expect(res.body).toEqual({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0
      }
    });
  });

  it.each([
    ['missing q', {}],

    ['empty q', { q: '' }],

    ['whitespace q', { q: '   ' }],

    ['short q', { q: 'a' }],

    ['long q', { q: 'a'.repeat(151) }],

    ['invalid type', {
      q: 'pho',
      type: 'ALL'
    }],

    ['invalid page', {
      q: 'pho',
      page: 0
    }],

    ['negative page', {
      q: 'pho',
      page: -1
    }],

    ['decimal page', {
      q: 'pho',
      page: 1.5
    }],

    ['invalid limit', {
      q: 'pho',
      limit: 0
    }],

    ['limit exceeds maximum', {
      q: 'pho',
      limit: 51
    }]
  ])('returns 400 for %s', async (_name, query) => {
    const res = await request(app)
      .get(endpoint)
      .query(query);

    expect(res.status).toBe(400);

    expect(res.body.error.code)
      .toBe('VALIDATION_ERROR');

    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns 500 when RPC fails', async () => {
    vi.spyOn(console, 'error')
      .mockImplementation(() => {});

    rpc.mockResolvedValue({
      data: null,
      error: {
        message: 'Database error'
      }
    });

    const res = await request(app)
      .get(endpoint)
      .query({ q: 'pho bo' });

    expect(res.status).toBe(500);

    expect(res.body.error.code)
      .toBe('INTERNAL_ERROR');
  });
});