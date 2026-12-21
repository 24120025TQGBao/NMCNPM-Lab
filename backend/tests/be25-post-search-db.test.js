
import {
  describe,
  it,
  expect,
  beforeAll
} from 'vitest';

import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { createApp } from '../src/app.js';
import { getAnonClient } from '../src/lib/supabase.js';

describe.skipIf(process.env.BE25_RUN_REAL_DB !== '1')(
  'BE25 - Post search (real database)',
  () => {
    let app;
    let recipe;
    let review;

    function keyword(post) {
      return post.tieu_de.trim().slice(0, 150);
    }

    async function search(
      q,
      type = 'RECIPE',
      page = 1,
      limit = 20
    ) {
      return request(app)
        .get('/api/posts/search')
        .query({ q, type, page, limit });
    }

    beforeAll(async () => {
      app = createApp();

      const db = getAnonClient();

      // Lấy bài RECIPE công khai từ database thật.
      const {
        data: recipes,
        error: recipeError
      } = await db
        .from('bai_dang')
        .select('ma_bai, tieu_de')
        .eq('loai_bai', 'RECIPE')
        .eq('trang_thai', 'PUBLIC')
        .not('ma_ct', 'is', null)
        .order('tao_luc', { ascending: false })
        .order('ma_bai', { ascending: false })
        .limit(50);

      if (recipeError) throw recipeError;

      recipe = recipes?.find(
        post => post.tieu_de?.trim().length >= 2
      );

      // Lấy bài REVIEW công khai của quán ACTIVE.
      const {
        data: reviews,
        error: reviewError
      } = await db
        .from('bai_dang')
        .select(`
          ma_bai,
          tieu_de,
          diem_danh_gia,
          gia_da_tra,
          ma_mon_da_dung,
          quan_an!inner(trang_thai)
        `)
        .eq('loai_bai', 'REVIEW')
        .eq('trang_thai', 'PUBLIC')
        .eq('quan_an.trang_thai', 'ACTIVE')
        .order('tao_luc', { ascending: false })
        .order('ma_bai', { ascending: false })
        .limit(50);

      if (reviewError) throw reviewError;

      review = reviews?.find(
        post => post.tieu_de?.trim().length >= 2
      );

      if (!recipe) {
        throw new Error(
          'Không tìm thấy bài RECIPE công khai để test'
        );
      }

      if (!review) {
        throw new Error(
          'Không tìm thấy bài REVIEW công khai để test'
        );
      }

    }, 30000);

    // Tìm kiếm bài RECIPE và REVIEW có thật.
    it.each(['RECIPE', 'REVIEW'])(
      'finds existing %s posts',
      async type => {
        const post = type === 'RECIPE'
          ? recipe
          : review;

        const res = await search(
          keyword(post),
          type,
          1,
          50
        );

        expect(res.status).toBe(200);

        expect(res.body.meta.total)
          .toBeGreaterThan(0);

        expect(res.body.data).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: post.ma_bai,
              type,
              title: post.tieu_de
            })
          ])
        );

        for (const item of res.body.data) {
          expect(item.type).toBe(type);
        }
      },
      15000
    );

    // Tìm kiếm không phân biệt hoa thường.
    it('is case-insensitive', async () => {
      const q = keyword(recipe);

      const original = await search(q);
      const modified = await search(q.toUpperCase());

      expect(original.status).toBe(200);
      expect(modified.status).toBe(200);

      expect(original.body.meta.total)
        .toBeGreaterThan(0);

      expect(modified.body.meta.total)
        .toBe(original.body.meta.total);

      expect(modified.body.data.map(post => post.id))
        .toEqual(
          original.body.data.map(post => post.id)
        );
    }, 15000);

    // Tìm kiếm tiếng Việt không dấu.
    it('returns equivalent results for accent-normalized query', async () => {
      const q = keyword(recipe);

      const normalized = q
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D');

      const original = await search(q);
      const modified = await search(normalized);

      expect(original.status).toBe(200);
      expect(modified.status).toBe(200);

      expect(original.body.meta.total)
        .toBeGreaterThan(0);

      expect(modified.body.meta.total)
        .toBe(original.body.meta.total);

      expect(modified.body.data.map(post => post.id))
        .toEqual(
          original.body.data.map(post => post.id)
        );
    }, 15000);

    // Kiểm tra phân trang.
    it('paginates without changing total count', async () => {
      const q = keyword(recipe);

      const first = await search(q, 'RECIPE', 1, 1);
      const second = await search(q, 'RECIPE', 2, 1);

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);

      expect(first.body.meta.total)
        .toBeGreaterThan(0);

      expect(first.body.meta.total)
        .toBe(second.body.meta.total);

      expect(first.body.meta.page).toBe(1);
      expect(second.body.meta.page).toBe(2);

      expect(first.body.meta.limit).toBe(1);
      expect(second.body.meta.limit).toBe(1);

      expect(first.body.data).toHaveLength(1);

      if (first.body.meta.total > 1) {
        expect(second.body.data).toHaveLength(1);

        expect(first.body.data[0].id)
          .not.toBe(second.body.data[0].id);
      } else {
        expect(second.body.data).toEqual([]);
      }
    }, 15000);

    // Trang vượt quá số lượng kết quả.
    it('returns empty page when offset exceeds total', async () => {
      const q = keyword(recipe);

      const first = await search(q, 'RECIPE', 1, 1);

      expect(first.status).toBe(200);

      const nextPage = first.body.meta.total + 1;

      const res = await search(
        q,
        'RECIPE',
        nextPage,
        1
      );

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);

      expect(res.body.meta.total)
        .toBe(first.body.meta.total);
    }, 15000);

    // Không có bài đăng phù hợp.
    it('returns empty results for unknown keyword', async () => {
      const res = await search(randomUUID());

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.total).toBe(0);
    }, 15000);

    // Kiểm tra thông tin tương tác.
    it('returns interaction counts without dislikes', async () => {
      const res = await search(keyword(recipe));

      expect(res.status).toBe(200);

      expect(res.body.data.length)
        .toBeGreaterThan(0);

      for (const post of res.body.data) {
        expect(post.like_count)
          .toBeGreaterThanOrEqual(0);

        expect(post.comment_count)
          .toBeGreaterThanOrEqual(0);

        expect(post.share_count)
          .toBeGreaterThanOrEqual(0);

        expect(post)
          .not.toHaveProperty('dislike_count');
      }
    }, 15000);

    // So sánh thông tin REVIEW với database.
    it('returns actual REVIEW rating and price', async () => {
      const res = await search(
        keyword(review),
        'REVIEW',
        1,
        50
      );

      expect(res.status).toBe(200);

      const post = res.body.data.find(
        item => item.id === review.ma_bai
      );

      expect(post).toBeDefined();

      expect(post.rating)
        .toBe(review.diem_danh_gia);

      expect(post.price_paid)
        .toBe(review.gia_da_tra);

      expect(post.restaurant).not.toBeNull();

      expect(post.restaurant)
        .toHaveProperty('id');

      expect(post.restaurant)
        .toHaveProperty('name');

      if (review.ma_mon_da_dung === null) {
        expect(post.dish).toBeNull();
      } else {
        expect(post.dish.id)
          .toBe(review.ma_mon_da_dung);
      }
    }, 15000);

    // Không làm lộ email tác giả.
    it.each(['RECIPE', 'REVIEW'])(
      'does not expose author email for %s',
      async type => {
        const post = type === 'RECIPE'
          ? recipe
          : review;

        const res = await search(
          keyword(post),
          type
        );

        expect(res.status).toBe(200);

        expect(res.body.data.length)
          .toBeGreaterThan(0);

        for (const item of res.body.data) {
          expect(item.author)
            .toHaveProperty('id');

          expect(item.author)
            .toHaveProperty('display_name');

          expect(item.author)
            .not.toHaveProperty('email');
        }
      },
      15000
    );

    // Kiểm tra validation.
    it.each([
      ['', 'RECIPE', 1, 20],
      ['a', 'RECIPE', 1, 20],
      ['a'.repeat(151), 'RECIPE', 1, 20],
      ['pho', 'ALL', 1, 20],
      ['pho', 'RECIPE', 0, 20],
      ['pho', 'RECIPE', 1, 0],
      ['pho', 'RECIPE', 1, 51]
    ])(
      'rejects invalid parameters: %s, %s, %s, %s',
      async (q, type, page, limit) => {
        const res = await search(
          q,
          type,
          page,
          limit
        );

        expect(res.status).toBe(400);

        expect(res.body.error.code)
          .toBe('VALIDATION_ERROR');
      }
    );
  }
);
