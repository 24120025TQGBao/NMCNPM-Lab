import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';
import { menuPriceBodySchema } from '../src/schemas/restaurants.schema.js';
import * as restaurants from '../src/services/restaurants.service.js';

const userId = '44444444-4444-4444-4444-444444444444';
const auth = { Authorization: 'Bearer valid-token' };
const restaurant = {
  name: 'Phở Hòa',
  address: '260C Pasteur',
  location: { lat: 10.7868, lng: 106.6915 }
};
const root = '/api/restaurants';
const menuItem = `${root}/12/menu/17`;
const reviews = `${root}/12/reviews`;
const mine = '/api/me/restaurants';
const memberRoutes = [
  ['post', root, restaurant],
  ['put', `${root}/12`, restaurant],
  ['delete', `${root}/12`],
  ['put', menuItem, { price: 65000 }],
  ['delete', menuItem],
  ['get', mine]
];

function expectValidation(response, field) {
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe('VALIDATION_ERROR');
  expect(response.body.error.details.map(detail => detail.field)).toContain(field);
}

function expectPending(response) {
  expect(response.status).toBe(501);
  expect(response.body).toEqual({
    error: { code: 'NOT_IMPLEMENTED', message: 'Chức năng đang được phát triển' }
  });
}

let app;
let getUser;
let profile;

beforeEach(() => {
  getUser = vi.fn().mockResolvedValue({ data: { user: { id: userId } }, error: null });
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({ auth: { getUser } });
  profile = {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { trang_thai: 'ACTIVE' }, error: null })
  };
  vi.spyOn(supabase, 'createUserClient').mockReturnValue(profile);
  app = createApp();
});

afterEach(() => vi.restoreAllMocks());

describe('BE21 — quyền truy cập và khung dịch vụ', () => {
  it.each(memberRoutes)('%s %s yêu cầu token', async (method, path) => {
    const response = await request(app)[method](path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it.each(memberRoutes)('%s %s trả 501 cho thành viên ACTIVE', async (method, path, body) => {
    const response = await request(app)[method](path).set(auth).send(body);
    expectPending(response);
    expect(supabase.createUserClient).toHaveBeenCalledWith('valid-token');
    expect(profile.from.mock.calls).toEqual([['nguoi_dung']]);
    expect(profile.eq).toHaveBeenCalledWith('ma_nd', userId);
  });

  it.each([
    [{ trang_thai: 'LOCKED' }, 403, 'FORBIDDEN'],
    [null, 409, 'PROFILE_NOT_FOUND']
  ])('kiểm tra hồ sơ %j trước khi ghi', async (data, status, code) => {
    profile.maybeSingle.mockResolvedValue({ data, error: null });
    const response = await request(app).post(root).set(auth).send(restaurant);
    expect(response.status).toBe(status);
    expect(response.body.error.code).toBe(code);
  });

  it('cho khách đọc đánh giá, dùng client công khai và phân trang mặc định', async () => {
    const client = {};
    const list = vi.spyOn(restaurants, 'listRestaurantReviews');
    const response = await request(createApp({ restaurantsClient: client })).get(reviews);
    expectPending(response);
    expect(list).toHaveBeenCalledWith(client, 12, { page: 1, limit: 20 });
    expect(getUser).not.toHaveBeenCalled();
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it('từ chối token hết hạn trước khi đọc hồ sơ', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'expired' } });
    const response = await request(app).get(mine).set(auth);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it('lấy quán của người gọi theo token và chuyển phân trang thành số', async () => {
    const list = vi.spyOn(restaurants, 'listMyRestaurants');
    const response = await request(app).get(mine).set(auth)
      .query({ page: 2, limit: 50, owner_id: 'fake' });
    expectPending(response);
    expect(list).toHaveBeenCalledWith({ userId, accessToken: 'valid-token' }, { page: 2, limit: 50 });
  });
});

describe('BE21 — thông tin quán', () => {
  it('làm sạch văn bản, đặt mặc định và bỏ qua danh tính trong body', async () => {
    const create = vi.spyOn(restaurants, 'createRestaurant');
    const response = await request(app).post(root).set(auth).send({
      ...restaurant,
      name: ' <b>Phở Hòa</b> ',
      address: ' 260C Pasteur ',
      opening_hours: null,
      description: ' <i>Phở bò</i> ',
      user_id: 'fake', owner_id: 'fake', author_id: 'fake'
    });
    expectPending(response);
    expect(create).toHaveBeenCalledWith({ userId, accessToken: 'valid-token' }, {
      ...restaurant, opening_hours: null, description: 'Phở bò', confirm_not_duplicate: false
    });
  });

  it.each([
    ['name', { name: undefined }],
    ['name', { name: ' <b>A</b> ' }],
    ['name', { name: 'a'.repeat(151) }],
    ['address', { address: ' 1234 ' }],
    ['address', { address: 'a'.repeat(301) }],
    ['location', { location: null }],
    ['location.lat', { location: { lng: 10 } }],
    ['location.lat', { location: { lat: '0', lng: 10 } }],
    ['location.lat', { location: { lat: -90.01, lng: 10 } }],
    ['location.lat', { location: { lat: 90.01, lng: 10 } }],
    ['location.lng', { location: { lat: 10 } }],
    ['location.lng', { location: { lat: 10, lng: -181 } }],
    ['location.lng', { location: { lat: 10, lng: 181 } }],
    ['opening_hours', { opening_hours: '  ' }],
    ['opening_hours', { opening_hours: 'a'.repeat(101) }],
    ['description', { description: '<br>' }],
    ['description', { description: 'a'.repeat(1001) }],
    ['confirm_not_duplicate', { confirm_not_duplicate: 'false' }]
  ])('POST trả 400 tại %s', async (field, override) => {
    const response = await request(app).post(root).set(auth).send({ ...restaurant, ...override });
    expectValidation(response, field);
  });

  it('PUT yêu cầu đủ thông tin quán', async () => {
    const response = await request(app).put(`${root}/12`).set(auth).send({ name: restaurant.name });
    expectValidation(response, 'address');
    expectValidation(response, 'location');
  });

  it.each([[-90, -180], [90, 180]])('chấp nhận tọa độ biên %s, %s', async (lat, lng) => {
    const response = await request(app).put(`${root}/12`).set(auth).send({
      name: 'a'.repeat(150), address: 'a'.repeat(300), location: { lat, lng },
      opening_hours: 'a'.repeat(100), description: 'a'.repeat(1000), confirm_not_duplicate: true
    });
    expectPending(response);
  });
});

describe('BE21 — định danh, phân trang và giá', () => {
  it.each([
    ['get', `${root}/abc/reviews`, 'id'],
    ['delete', `${root}/0`, 'id'],
    ['put', `${root}/01`, 'id'],
    ['put', `${root}/1.5/menu/17`, 'id'],
    ['put', `${root}/12/menu/abc`, 'dishId'],
    ['delete', `${root}/12/menu/-1`, 'dishId'],
    ['delete', `${root}/12/menu/1000000000000000`, 'dishId']
  ])('%s %s trả 400 tại %s', async (method, path, field) => {
    const response = await request(app)[method](path).set(auth).send({ ...restaurant, price: 0 });
    expectValidation(response, field);
  });

  it.each([reviews, mine])('kiểm tra phân trang trên %s', async path => {
    const response = await request(app).get(path).set(auth).query({ page: 0, limit: 51 });
    expectValidation(response, 'page');
    expectValidation(response, 'limit');
  });

  it.each([undefined, null, '65000', -1, 0.001, 1e-7, 1e10])('từ chối giá %s', async price => {
    const response = await request(app).put(menuItem).set(auth).send({ price });
    expectValidation(response, 'price');
  });

  it('từ chối giá không hữu hạn', () => {
    expect(menuPriceBodySchema.safeParse({ price: Infinity }).success).toBe(false);
  });

  it.each([0, 0.29, 9999999999.99])('chấp nhận giá %s', async price => {
    const response = await request(app).put(menuItem).set(auth).send({ price });
    expectPending(response);
  });
});
