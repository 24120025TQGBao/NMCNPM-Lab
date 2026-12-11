import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';

const CALLER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'profile-test-token';
const profilePath = '/api/me/profile';
const allergyPath = '/api/me/allergies';
const profileInput = { display_name: 'Minh', avatar_url: 'https://example.test/avatar', dietary_notes: 'Món ít cay' };
const emptyAllergies = { allergy_group_ids: [], ingredient_restrictions: [] };
const allergyInput = {
  allergy_group_ids: [7, 2],
  ingredient_restrictions: [{ ingredient_id: 9, type: 'AVOID' }, { ingredient_id: 3, type: 'ALLERGY' }]
};
const storedAllergies = {
  allergy_group_ids: [2, 7],
  ingredient_restrictions: [{ ingredient_id: 3, type: 'ALLERGY' }, { ingredient_id: 9, type: 'AVOID' }]
};
const namedAllergies = {
  ...storedAllergies,
  ingredient_restrictions: [
    { ingredient_id: 3, type: 'ALLERGY', name: 'Tôm' },
    { ingredient_id: 9, type: 'AVOID', name: 'Hành' }
  ]
};

function setup() {
  const account = { ten_hien_thi: 'Ban đầu', anh_dai_dien: null, trang_thai: 'ACTIVE',
    ho_so_an_uong: { ghi_chu_an_uong: null } };
  let restrictions = emptyAllergies;
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: account })) };
  const rpc = vi.fn(async (name, args) => {
    switch (name) {
      case 'update_own_profile':
        account.ten_hien_thi = args.p_display_name;
        account.anh_dai_dien = args.p_avatar_url;
        account.ho_so_an_uong.ghi_chu_an_uong = args.p_dietary_notes;
        break;
      case 'replace_own_allergies':
        restrictions = args.p_group_ids.length ? storedAllergies : emptyAllergies;
        break;
      case 'get_own_allergies':
        return { data: restrictions };
      default:
        throw new Error('Unexpected RPC');
    }
    return { error: null };
  });
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: CALLER } } }) }
  });
  const ingredientQuery = {
    select: vi.fn().mockReturnThis(),
    in: vi.fn().mockResolvedValue({ data: [
      { ma_nl: 3, ten_nl: 'Tôm' }, { ma_nl: 9, ten_nl: 'Hành' }
    ], error: null })
  };
  const userClient = vi.spyOn(supabase, 'createUserClient').mockReturnValue({
    from: table => table === 'nguyen_lieu' ? ingredientQuery : query,
    rpc
  });
  const app = request(createApp());
  return { app, account, query, ingredientQuery, rpc, userClient };
}

function authenticated(app, method, url) {
  return app[method](url).set('Authorization', `Bearer ${TOKEN}`);
}

afterEach(() => vi.restoreAllMocks());

it.each([['get', profilePath], ['put', profilePath], ['get', allergyPath], ['put', allergyPath]])(
  'requires authentication for %s %s', async (method, path) => {
    const { app, userClient } = setup();
    const response = await app[method](path);
    expect(response).toMatchObject({ status: 401, body: { error: { code: 'UNAUTHORIZED' } } });
    expect(userClient).not.toHaveBeenCalled();
  }
);

it.each([false, true])('returns 409 when a required profile is missing (account present: %s)', async present => {
  const { app, query, account, rpc } = setup();
  account.ho_so_an_uong = null;
  if (!present) query.maybeSingle.mockResolvedValue({ data: null });
  rpc.mockResolvedValue({ data: null, error: null });

  for (const path of [profilePath, allergyPath]) {
    const response = await authenticated(app, 'get', path);
    expect(response).toMatchObject({ status: 409, body: { error: { code: 'PROFILE_NOT_FOUND' } } });
  }
});

it('saves and reads only the authenticated profile, disregarding a submitted user_id', async () => {
  const { app, query, rpc, userClient } = setup();
  const put = await authenticated(app, 'put', profilePath)
    .send({ ...profileInput, display_name: '   Minh  ', user_id: OTHER });
  const get = await authenticated(app, 'get', `${profilePath}?user_id=${OTHER}`);

  expect(put.status).toBe(200);
  expect(put.body).toEqual({ data: profileInput });
  expect(get.body).toEqual(put.body);
  expect(userClient).toHaveBeenCalledWith(TOKEN);
  expect(query.eq).toHaveBeenCalledExactlyOnceWith('ma_nd', CALLER);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('update_own_profile', {
    p_display_name: 'Minh', p_avatar_url: profileInput.avatar_url, p_dietary_notes: profileInput.dietary_notes
  });
});

it('replaces, reads and clears both lists, disregarding a submitted user_id', async () => {
  const { app, rpc, query, ingredientQuery, userClient } = setup();
  const put = await authenticated(app, 'put', allergyPath).send({ ...allergyInput, user_id: OTHER });
  const get = await authenticated(app, 'get', allergyPath);

  expect(put.status).toBe(200);
  expect(put.body).toEqual({ data: namedAllergies });
  expect(get.body).toEqual(put.body);
  expect(ingredientQuery.in).toHaveBeenCalledWith('ma_nl', [3, 9]);
  expect(rpc).toHaveBeenCalledWith('replace_own_allergies', {
    p_group_ids: allergyInput.allergy_group_ids, p_ingredient_restrictions: allergyInput.ingredient_restrictions
  });
  expect(rpc).toHaveBeenCalledWith('get_own_allergies', {}, { get: true });
  expect(userClient).toHaveBeenCalledWith(TOKEN);
  expect(query.eq).toHaveBeenCalledExactlyOnceWith('ma_nd', CALLER);

  const clear = await authenticated(app, 'put', allergyPath).send(emptyAllergies);
  expect(clear.status).toBe(200);
  expect((await authenticated(app, 'get', allergyPath)).body).toEqual({ data: emptyAllergies });
});

it('does not claim a restriction name when its ingredient row cannot be read', async () => {
  const { app, ingredientQuery } = setup();
  ingredientQuery.in.mockResolvedValue({ data: [{ ma_nl: 3, ten_nl: 'Tôm' }], error: null });
  const response = await authenticated(app, 'put', allergyPath).send(allergyInput);
  expect(response.status).toBe(500);
  expect(response.body.error.code).toBe('INTERNAL_ERROR');
  expect(response.text).not.toContain('Nguyên liệu #9');
});

it.each([
  [profilePath, { ...profileInput, display_name: 15 }],
  [profilePath, { ...profileInput, vai_tro: 'ADMIN' }],
  [profilePath, { ...profileInput, avatar_url: 'ftp://example.test/avatar' }],
  [profilePath, { ...profileInput, dietary_notes: 'a'.repeat(2001) }],
  [allergyPath, { ...allergyInput, allergy_group_ids: [2, 2] }],
  [allergyPath, { ...allergyInput, ingredient_restrictions: [{ ingredient_id: 9, type: 'OTHER' }] }],
  [allergyPath, { ...allergyInput, ingredient_restrictions: [
    { ingredient_id: 9, type: 'AVOID' }, { ingredient_id: 9, type: 'ALLERGY' }
  ] }],
  [allergyPath, { ...allergyInput, allergy_group_ids: ['2'] }],
  [allergyPath, { ...allergyInput, ma_nd: OTHER }]
])('rejects invalid input on %s before accessing data', async (path, input) => {
  const { app, userClient } = setup();
  const response = await authenticated(app, 'put', path).send(input);
  expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
  expect(userClient).not.toHaveBeenCalled();
});

it.each([
  ['23503', 400, 'VALIDATION_ERROR'],
  ['P0002', 409, 'PROFILE_NOT_FOUND'],
  ['XX000', 500, 'INTERNAL_ERROR']
])('maps database error %s without exposing details', async (code, status, errorCode) => {
  const { app, rpc } = setup();
  rpc.mockResolvedValue({ error: { code, message: 'private data fixture' } });
  const response = await authenticated(app, 'put', allergyPath).send(allergyInput);
  expect(response).toMatchObject({ status, body: { error: { code: errorCode } } });
  expect(response.text).not.toContain('private data fixture');
});

it('returns 403 on all four routes when the verified account is locked', async () => {
  const { app, account, rpc } = setup();
  account.trang_thai = 'LOCKED';
  rpc.mockResolvedValue({ error: { code: '42501' } });

  for (const [path, body] of [[profilePath, profileInput], [allergyPath, allergyInput]]) {
    const get = await authenticated(app, 'get', path);
    const put = await authenticated(app, 'put', path).send(body);
    for (const response of [get, put]) {
      expect(response).toMatchObject({ status: 403, body: { error: { code: 'FORBIDDEN' } } });
    }
  }
});
