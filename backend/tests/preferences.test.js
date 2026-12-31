import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';

const CALLER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'preferences-test-token';
const preferencesPath = '/api/me/preferences';
const attributesPath = '/api/dish-attributes';

const ATTRIBUTES = [
  { ma_tt: 1, nhom_tt: 'LOAI_MON', gia_tri: 'Món nước' },
  { ma_tt: 2, nhom_tt: 'CATEGORY', gia_tri: 'Món khô' },
  { ma_tt: 3, nhom_tt: 'KHAU_VI', gia_tri: 'Cay' },
  { ma_tt: 4, nhom_tt: 'TASTE', gia_tri: 'Thanh' },
  { ma_tt: 5, nhom_tt: 'OTHER_GROUP', gia_tri: 'Không hỗ trợ' }
];

function createFakeUserClient({
  account = { ma_nd: CALLER, ten_hien_thi: 'Minh', anh_dai_dien: null, vai_tro: 'USER', trang_thai: 'ACTIVE' },
  attributes = ATTRIBUTES,
  initialPreferences = [],
  failOn = {}
} = {}) {
  let rows = initialPreferences.map(row => ({ ...row }));
  const operations = [];

  const client = {
    from(table) {
      if (table === 'nguoi_dung') {
        const builder = {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn((col, val) => {
            operations.push({ table, op: 'eq', col, val });
            return builder;
          }),
          maybeSingle: vi.fn(async () => ({ data: account, error: failOn.profile ?? null }))
        };
        return builder;
      }

      if (table === 'thuoc_tinh_mon') {
        let filterIds = null;
        const builder = {
          select: vi.fn().mockReturnThis(),
          in: vi.fn((_col, ids) => {
            filterIds = ids;
            return builder;
          }),
          then(resolve, reject) {
            if (failOn.attributes) {
              return Promise.resolve({ data: null, error: failOn.attributes }).then(resolve, reject);
            }
            const data = filterIds
              ? attributes.filter(item => filterIds.includes(item.ma_tt))
              : attributes;
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          }
        };
        return builder;
      }

      if (table === 'so_thich_nguoi_dung') {
        return {
          select() {
            let userFilter = null;
            const builder = {
              eq(col, val) {
                if (col === 'ma_nd') userFilter = val;
                operations.push({ table, op: 'select.eq', col, val });
                return builder;
              },
              then(resolve, reject) {
                if (failOn.select) {
                  return Promise.resolve({ data: null, error: failOn.select }).then(resolve, reject);
                }
                const data = rows
                  .filter(row => !userFilter || row.ma_nd === userFilter)
                  .map(row => ({ ma_tt: row.ma_tt }));
                return Promise.resolve({ data, error: null }).then(resolve, reject);
              }
            };
            return builder;
          },
          insert(payload) {
            operations.push({ table, op: 'insert', payload });
            if (failOn.insert) {
              return Promise.resolve({ error: failOn.insert });
            }
            for (const item of payload) {
              rows.push({ ma_nd: item.ma_nd, ma_tt: item.ma_tt });
            }
            return Promise.resolve({ error: null });
          },
          delete() {
            let userFilter = null;
            let idsFilter = null;
            const builder = {
              eq(col, val) {
                if (col === 'ma_nd') userFilter = val;
                return builder;
              },
              in(_col, ids) {
                idsFilter = ids;
                return builder;
              },
              then(resolve, reject) {
                operations.push({ table, op: 'delete', userFilter, idsFilter });
                if (failOn.delete) {
                  return Promise.resolve({ error: failOn.delete }).then(resolve, reject);
                }
                rows = rows.filter(
                  row => !(row.ma_nd === userFilter && idsFilter.includes(row.ma_tt))
                );
                return Promise.resolve({ error: null }).then(resolve, reject);
              }
            };
            return builder;
          }
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    }
  };

  return {
    client,
    operations,
    getRows: () => rows
  };
}

function setup(options = {}) {
  const fake = createFakeUserClient(options);
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: CALLER } } }) }
  });
  const userClientSpy = vi.spyOn(supabase, 'createUserClient').mockReturnValue(fake.client);
  const app = request(createApp());
  return { app, userClientSpy, ...fake };
}

function authenticated(app, method, url) {
  return app[method](url).set('Authorization', `Bearer ${TOKEN}`);
}

afterEach(() => vi.restoreAllMocks());

describe('GET /api/dish-attributes', () => {
  it('returns public CATEGORY and FLAVOR attributes sorted cleanly, ignoring unsupported groups', async () => {
    const client = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({
          data: [
            { ma_tt: 10, nhom_tt: 'Khẩu vị', gia_tri: 'Cay' },
            { ma_tt: 11, nhom_tt: 'Loại món', gia_tri: 'Món nước' },
            { ma_tt: 12, nhom_tt: 'TYPE', gia_tri: 'Món khô' },
            { ma_tt: 13, nhom_tt: 'TASTE', gia_tri: 'Thanh' },
            { ma_tt: 14, nhom_tt: 'KHAC', gia_tri: 'Bỏ qua' },
            { ma_tt: 15, nhom_tt: 'LOAI_MON', gia_tri: '   ' }
          ],
          error: null
        })
      })
    };

    const app = request(createApp({ dishAttributesClient: client }));
    const res = await app.get(attributesPath);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [
        { id: 12, group: 'CATEGORY', name: 'Món khô' },
        { id: 11, group: 'CATEGORY', name: 'Món nước' },
        { id: 10, group: 'FLAVOR', name: 'Cay' },
        { id: 13, group: 'FLAVOR', name: 'Thanh' }
      ]
    });
  });

  it('returns 500 without leaking DB errors', async () => {
    const client = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({
          data: null,
          error: { code: '42501', message: 'permission denied for table thuoc_tinh_mon' }
        })
      })
    };

    const app = request(createApp({ dishAttributesClient: client }));
    const res = await app.get(attributesPath);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(res.text).not.toContain('thuoc_tinh_mon');
  });
});

describe('GET and PUT /api/me/preferences', () => {
  it.each([['get'], ['put']])('requires authentication for %s /api/me/preferences', async method => {
    const { app, userClientSpy } = setup();
    const res = await app[method](preferencesPath);
    expect(res).toMatchObject({ status: 401, body: { error: { code: 'UNAUTHORIZED' } } });
    expect(userClientSpy).not.toHaveBeenCalled();
  });

  it('returns 409 PROFILE_NOT_FOUND when account profile is missing', async () => {
    const { app } = setup({ account: null });
    const getRes = await authenticated(app, 'get', preferencesPath);
    const putRes = await authenticated(app, 'put', preferencesPath).send({ attribute_ids: [1] });
    expect(getRes).toMatchObject({ status: 409, body: { error: { code: 'PROFILE_NOT_FOUND' } } });
    expect(putRes).toMatchObject({ status: 409, body: { error: { code: 'PROFILE_NOT_FOUND' } } });
  });

  it('returns 403 FORBIDDEN when the account is locked', async () => {
    const { app } = setup({
      account: { ma_nd: CALLER, ten_hien_thi: 'Locked', anh_dai_dien: null, vai_tro: 'USER', trang_thai: 'LOCKED' }
    });
    const getRes = await authenticated(app, 'get', preferencesPath);
    const putRes = await authenticated(app, 'put', preferencesPath).send({ attribute_ids: [1] });
    expect(getRes).toMatchObject({ status: 403, body: { error: { code: 'FORBIDDEN' } } });
    expect(putRes).toMatchObject({ status: 403, body: { error: { code: 'FORBIDDEN' } } });
  });

  it('saves, reloads, replaces, and clears only the authenticated user preferences, ignoring user_id', async () => {
    const { app, userClientSpy, getRows } = setup({
      initialPreferences: [{ ma_nd: OTHER, ma_tt: 2 }]
    });

    const initial = await authenticated(app, 'get', preferencesPath);
    expect(initial.status).toBe(200);
    expect(initial.body).toEqual({ data: { attribute_ids: [], attributes: [] } });

    const put = await authenticated(app, 'put', preferencesPath)
      .send({ attribute_ids: [3, 1], user_id: OTHER });
    expect(put.status).toBe(200);
    expect(put.body).toEqual({
      data: {
        attribute_ids: [1, 3],
        attributes: [
          { id: 1, group: 'CATEGORY', name: 'Món nước' },
          { id: 3, group: 'FLAVOR', name: 'Cay' }
        ]
      }
    });
    expect(userClientSpy).toHaveBeenCalledWith(TOKEN);

    const reloaded = await authenticated(app, 'get', `${preferencesPath}?user_id=${OTHER}`);
    expect(reloaded.status).toBe(200);
    expect(reloaded.body).toEqual(put.body);

    // Replace [1, 3] with [2, 4]
    const replaced = await authenticated(app, 'put', preferencesPath).send({ attribute_ids: [4, 2] });
    expect(replaced.status).toBe(200);
    expect(replaced.body).toEqual({
      data: {
        attribute_ids: [2, 4],
        attributes: [
          { id: 2, group: 'CATEGORY', name: 'Món khô' },
          { id: 4, group: 'FLAVOR', name: 'Thanh' }
        ]
      }
    });

    // Clear all
    const cleared = await authenticated(app, 'put', preferencesPath).send({ attribute_ids: [] });
    expect(cleared.status).toBe(200);
    expect(cleared.body).toEqual({ data: { attribute_ids: [], attributes: [] } });

    // Other user's saved preferences were never touched
    expect(getRows()).toEqual([{ ma_nd: OTHER, ma_tt: 2 }]);
  });

  it.each([
    ['missing attribute_ids', {}],
    ['non-array attribute_ids', { attribute_ids: '1' }],
    ['string ID in array', { attribute_ids: ['1'] }],
    ['duplicate IDs', { attribute_ids: [1, 1] }],
    ['zero ID', { attribute_ids: [0] }],
    ['negative ID', { attribute_ids: [-3] }],
    ['fractional ID', { attribute_ids: [1.5] }],
    ['extra ma_nd field', { attribute_ids: [1], ma_nd: OTHER }],
    ['extra vai_tro field', { attribute_ids: [1], vai_tro: 'ADMIN' }]
  ])('rejects invalid payload (%s) with 400 before touching database', async (_label, body) => {
    const { app, userClientSpy } = setup();
    const res = await authenticated(app, 'put', preferencesPath).send(body);
    expect(res).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
    expect(userClientSpy).not.toHaveBeenCalled();
  });

  it('rejects non-existent or unsupported attribute IDs without altering saved preferences', async () => {
    const { app, getRows } = setup({
      initialPreferences: [{ ma_nd: CALLER, ma_tt: 1 }]
    });

    const missingRes = await authenticated(app, 'put', preferencesPath).send({ attribute_ids: [1, 999] });
    expect(missingRes).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });

    const unsupportedRes = await authenticated(app, 'put', preferencesPath).send({ attribute_ids: [5] });
    expect(unsupportedRes).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });

    expect(getRows()).toEqual([{ ma_nd: CALLER, ma_tt: 1 }]);
  });

  it.each([
    ['42501', 403, 'FORBIDDEN'],
    ['23503', 400, 'VALIDATION_ERROR'],
    ['XX000', 500, 'INTERNAL_ERROR']
  ])('maps database write error %s without exposing details', async (code, status, errorCode) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = setup({
      failOn: { insert: { code, message: 'internal detail leak' } }
    });

    const res = await authenticated(app, 'put', preferencesPath).send({ attribute_ids: [1] });
    expect(res).toMatchObject({ status, body: { error: { code: errorCode } } });
    expect(res.text).not.toContain('internal detail leak');
  });
});
