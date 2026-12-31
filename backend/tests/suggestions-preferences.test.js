import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const TOKEN_A = 'token-user-a';
const TOKEN_B = 'token-user-b';

function dish(id, extra = {}) {
  return {
    ma_mon: id,
    ten_mon: `Món ${id}`,
    mo_ta_ngan: `Mô tả ${id}`,
    hinh_anh: `https://img.example/${id}.jpg`,
    trang_thai: 'ACTIVE',
    vung_mien: null,
    ...extra
  };
}

function createFakeSuggestionsClient(tables, { rpcResults = [], failTable } = {}) {
  const requested = [];
  const client = {
    from: vi.fn(table => {
      const filters = [];
      let columns = null;
      const builder = {
        select(cols) {
          columns = cols.split(',').map(col => col.trim());
          return builder;
        },
        eq(column, value) {
          filters.push(row => row[column] === value);
          return builder;
        },
        in(column, values) {
          filters.push(row => values.includes(row[column]));
          return builder;
        },
        then(resolve, reject) {
          requested.push(table);
          if (table === failTable) {
            return Promise.resolve({
              data: null,
              error: { message: `permission denied for table ${table}`, code: '42501' }
            }).then(resolve, reject);
          }
          const rows = (tables[table] ?? [])
            .filter(row => filters.every(fn => fn(row)))
            .map(row => Object.fromEntries(columns.map(col => [col, row[col]])));
          return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
        }
      };
      return builder;
    }),
    rpc: vi.fn(async name => {
      if (name === 'match_dishes_v2') {
        return { data: rpcResults, error: null };
      }
      if (name === 'recipe_allergy_assessment') {
        return { data: [{ excluded: false, unknown_ingredient_ids: [] }], error: null };
      }
      throw new Error(`Unexpected RPC: ${name}`);
    })
  };
  return { client, requested };
}

const BASE_TABLES = {
  mon_an: [
    dish(1, { vung_mien: 'BAC' }),
    dish(2, { vung_mien: 'TRUNG' }),
    dish(3, { vung_mien: 'NAM' }),
    dish(4, { vung_mien: 'NAM' }),
    dish(5, { vung_mien: 'BAC' })
  ],
  tag: [
    { ma_tag: 10, slug: 'troi-mua', ten_tag: 'Trời mưa' }
  ],
  mon_an_tag: [
    { ma_mon: 1, ma_tag: 10 },
    { ma_mon: 2, ma_tag: 10 },
    { ma_mon: 3, ma_tag: 10 },
    { ma_mon: 4, ma_tag: 10 },
    { ma_mon: 5, ma_tag: 10 }
  ],
  cong_thuc: [
    { ma_ct: 101, ma_mon: 1, thoi_gian_phut: 30, trang_thai: 'ACTIVE' },
    { ma_ct: 102, ma_mon: 2, thoi_gian_phut: 25, trang_thai: 'ACTIVE' },
    { ma_ct: 103, ma_mon: 3, thoi_gian_phut: 20, trang_thai: 'ACTIVE' },
    { ma_ct: 104, ma_mon: 4, thoi_gian_phut: 15, trang_thai: 'ACTIVE' },
    { ma_ct: 105, ma_mon: 5, thoi_gian_phut: 10, trang_thai: 'ACTIVE' }
  ],
  // Attr 1 = Món nước, Attr 2 = Món khô, Attr 3 = Cay, Attr 4 = Thanh
  mon_an_thuoc_tinh: [
    { ma_mon: 1, ma_tt: 2 }, // Món khô
    { ma_mon: 2, ma_tt: 1 }, // Món nước
    { ma_mon: 3, ma_tt: 1 }, // Món nước + Cay
    { ma_mon: 3, ma_tt: 3 },
    { ma_mon: 4, ma_tt: 3 }, // Cay
    { ma_mon: 5, ma_tt: 1 }, // Món nước + Cay (dùng cho test dị ứng)
    { ma_mon: 5, ma_tt: 3 }
  ],
  so_thich_nguoi_dung: [
    { ma_nd: USER_A, ma_tt: 1 }, // User A thích Món nước + Cay
    { ma_nd: USER_A, ma_tt: 3 },
    { ma_nd: USER_B, ma_tt: 2 }  // User B thích Món khô
  ]
};

const ALL_ELIGIBLE = [1, 2, 3, 4, 5].map(id => ({
  ma_mon: id,
  ma_ct: 100 + id,
  is_incomplete: false,
  unknown_allergy_ingredients: []
}));

function mockAuthByToken() {
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
    auth: {
      getUser: vi.fn(async token => {
        if (token === TOKEN_A) return { data: { user: { id: USER_A } }, error: null };
        if (token === TOKEN_B) return { data: { user: { id: USER_B } }, error: null };
        return { data: { user: null }, error: { message: 'Invalid token' } };
      })
    }
  });
}

const ids = res => res.body.data.map(item => item.id);

describe('GET /api/suggestions preference prioritization (FS02)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockAuthByToken();
  });

  afterEach(() => vi.restoreAllMocks());

  it('keeps guest results unchanged and does not query preferences tables', async () => {
    const fake = createFakeSuggestionsClient(BASE_TABLES, { rpcResults: ALL_ELIGIBLE });
    const app = request(createApp({ suggestionsClient: fake.client }));

    const res = await app.get('/api/suggestions?limit=5');

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([1, 2, 3, 4, 5]);
    expect(fake.requested).not.toContain('so_thich_nguoi_dung');
    expect(fake.requested).not.toContain('mon_an_thuoc_tinh');
  });

  it('prioritizes dishes matching more saved preferences first for logged-in members, keeping non-matching dishes after', async () => {
    const fake = createFakeSuggestionsClient(BASE_TABLES, { rpcResults: ALL_ELIGIBLE });
    const app = request(createApp({ suggestionsClient: fake.client }));

    // User A prefers 1 (Món nước) and 3 (Cay):
    // score 2: dishes 3, 5; score 1: dishes 2, 4; score 0: dish 1
    const resA = await app
      .get('/api/suggestions?limit=5')
      .set('Authorization', `Bearer ${TOKEN_A}`);
    expect(resA.status).toBe(200);
    expect(ids(resA)).toEqual([3, 5, 2, 4, 1]);

    // User B prefers 2 (Món khô):
    // score 1: dish 1; score 0: dishes 2, 3, 4, 5
    const resB = await app
      .get('/api/suggestions?limit=5')
      .set('Authorization', `Bearer ${TOKEN_B}`);
    expect(resB.status).toBe(200);
    expect(ids(resB)).toEqual([1, 2, 3, 4, 5]);
  });

  it('falls back to default order when logged-in member has no saved preferences', async () => {
    const tables = { ...BASE_TABLES, so_thich_nguoi_dung: [] };
    const fake = createFakeSuggestionsClient(tables, { rpcResults: ALL_ELIGIBLE });
    const app = request(createApp({ suggestionsClient: fake.client }));

    const res = await app
      .get('/api/suggestions?limit=5')
      .set('Authorization', `Bearer ${TOKEN_A}`);

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([1, 2, 3, 4, 5]);
    expect(fake.requested).toContain('so_thich_nguoi_dung');
    expect(fake.requested).not.toContain('mon_an_thuoc_tinh');
  });

  it('keeps preference tiers prioritized even when random=true and across exclude pagination', async () => {
    const fake = createFakeSuggestionsClient(BASE_TABLES, { rpcResults: ALL_ELIGIBLE });
    const app = request(createApp({ suggestionsClient: fake.client }));

    // Across many random runs, top 2 are always {3, 5}, next 2 are always {2, 4}, last is always 1
    for (let run = 0; run < 20; run += 1) {
      const res = await app
        .get('/api/suggestions?random=true&limit=5')
        .set('Authorization', `Bearer ${TOKEN_A}`);
      expect(res.status).toBe(200);
      const resultIds = ids(res);
      expect(resultIds.slice(0, 2).sort()).toEqual([3, 5]);
      expect(resultIds.slice(2, 4).sort()).toEqual([2, 4]);
      expect(resultIds[4]).toBe(1);
    }

    // Sequential "Đổi món" session: preferred dishes always come before non-preferred dish 1
    const seen = [];
    for (let step = 0; step < 5; step += 1) {
      const exclude = seen.length ? `&exclude=${seen.join(',')}` : '';
      const res = await app
        .get(`/api/suggestions?random=true${exclude}`)
        .set('Authorization', `Bearer ${TOKEN_A}`);
      expect(res.status).toBe(200);
      seen.push(res.body.data[0].id);
    }
    expect(seen.slice(0, 2).sort()).toEqual([3, 5]);
    expect(seen.slice(2, 4).sort()).toEqual([2, 4]);
    expect(seen[4]).toBe(1);
  });

  it('still enforces allergy exclusion before preference prioritization (QA10 S06)', async () => {
    // Dish 5 matches BOTH of User A's preferences, but is excluded by allergy RPC!
    const eligibleWithoutDish5 = ALL_ELIGIBLE.filter(item => item.ma_mon !== 5);
    const fake = createFakeSuggestionsClient(BASE_TABLES, { rpcResults: eligibleWithoutDish5 });
    const app = request(createApp({ suggestionsClient: fake.client }));

    const res = await app
      .get('/api/suggestions?limit=5')
      .set('Authorization', `Bearer ${TOKEN_A}`);

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([3, 2, 4, 1]);
    expect(ids(res)).not.toContain(5);
  });

  it('combines preference prioritization with region and tag chips', async () => {
    const fake = createFakeSuggestionsClient(BASE_TABLES, { rpcResults: ALL_ELIGIBLE });
    const app = request(createApp({ suggestionsClient: fake.client }));

    // Region NAM has dish 3 (score 2) and dish 4 (score 1)
    const res = await app
      .get('/api/suggestions?vung_mien=NAM&the=TROI_MUA&limit=5')
      .set('Authorization', `Bearer ${TOKEN_A}`);

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([3, 4]);
  });

  it.each(['so_thich_nguoi_dung', 'mon_an_thuoc_tinh'])(
    'returns 500 without leaking table names when reading %s fails',
    async failTable => {
      const fake = createFakeSuggestionsClient(BASE_TABLES, { rpcResults: ALL_ELIGIBLE, failTable });
      const app = request(createApp({ suggestionsClient: fake.client }));

      const res = await app
        .get('/api/suggestions?limit=5')
        .set('Authorization', `Bearer ${TOKEN_A}`);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.text).not.toContain(failTable);
    }
  );
});
