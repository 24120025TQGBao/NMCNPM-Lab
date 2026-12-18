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

function expectError(response, status, code) {
  expect(response.status).toBe(status);
  expect(response.body.error.code).toBe(code);
}

// Client Supabase giả: mỗi truy vấn lấy kết quả kế tiếp trong hàng đợi của bảng (hoặc rpc:tên).
// Hàng đợi hết mà vẫn còn truy vấn nghĩa là code gọi thừa, test sẽ báo lỗi.
function makeDb() {
  const queues = {};
  const log = [];
  const next = key => {
    const queue = queues[key];
    if (!queue?.length) throw new Error(`Truy vấn ngoài dự kiến: ${key}`);
    return { data: null, error: null, ...queue.shift() };
  };
  const db = {
    log,
    queue(key, ...results) {
      (queues[key] ??= []).push(...results);
      return db;
    },
    from(table) {
      const query = { table, ops: [] };
      log.push(query);
      const proxy = new Proxy({}, {
        get(_, method) {
          if (method === 'then') {
            return (resolve, reject) => Promise.resolve().then(() => next(table)).then(resolve, reject);
          }
          return (...args) => {
            query.ops.push([method, args]);
            return method === 'single' || method === 'maybeSingle'
              ? Promise.resolve().then(() => next(table))
              : proxy;
          };
        }
      });
      return proxy;
    },
    rpc(name, args) {
      log.push({ rpc: name, args });
      return Promise.resolve().then(() => next(`rpc:${name}`));
    },
    queries: table => log.filter(entry => entry.table === table),
    rpcCalls: name => log.filter(entry => entry.rpc === name)
  };
  return db;
}

const has = (query, method, ...args) => query.ops.some(
  ([name, got]) => name === method && JSON.stringify(got) === JSON.stringify(args)
);

const row = (overrides = {}) => ({
  ma_quan: 12,
  ma_chu_so_huu: userId,
  ten_quan: 'Phở Hòa',
  dia_chi: '260C Pasteur',
  vi_do: 10.7868,
  kinh_do: 106.6915,
  gio_mo_cua: null,
  mo_ta: null,
  trang_thai: 'ACTIVE',
  la_du_lieu_mau: false,
  tao_luc: '2026-12-15T02:30:00.000Z',
  ...overrides
});

let app;
let getUser;
let db;

beforeEach(() => {
  getUser = vi.fn().mockResolvedValue({ data: { user: { id: userId } }, error: null });
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({ auth: { getUser } });
  // requireActiveMember đọc nguoi_dung một lần trước khi vào service.
  db = makeDb().queue('nguoi_dung', { data: { trang_thai: 'ACTIVE' } });
  vi.spyOn(supabase, 'createUserClient').mockReturnValue(db);
  app = createApp();
});

afterEach(() => vi.restoreAllMocks());

describe('BE21 — quyền truy cập', () => {
  it.each(memberRoutes)('%s %s yêu cầu token', async (method, path) => {
    const response = await request(app)[method](path);
    expectError(response, 401, 'UNAUTHORIZED');
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it.each(memberRoutes)('%s %s đọc hồ sơ theo token của người gọi', async (method, path, body) => {
    vi.spyOn(restaurants, 'createRestaurant').mockResolvedValue({});
    vi.spyOn(restaurants, 'updateRestaurant').mockResolvedValue({});
    vi.spyOn(restaurants, 'deleteRestaurant').mockResolvedValue();
    vi.spyOn(restaurants, 'upsertMenuItem').mockResolvedValue({});
    vi.spyOn(restaurants, 'deleteMenuItem').mockResolvedValue();
    vi.spyOn(restaurants, 'listMyRestaurants').mockResolvedValue({ data: [], meta: {} });
    const response = await request(app)[method](path).set(auth).send(body);
    expect(response.status).toBeLessThan(300);
    expect(supabase.createUserClient).toHaveBeenCalledWith('valid-token');
    expect(db.queries('nguoi_dung')).toHaveLength(1);
    expect(has(db.queries('nguoi_dung')[0], 'eq', 'ma_nd', userId)).toBe(true);
  });

  it.each([
    [{ trang_thai: 'LOCKED' }, 403, 'FORBIDDEN'],
    [null, 409, 'PROFILE_NOT_FOUND']
  ])('kiểm tra hồ sơ %j trước khi ghi', async (data, status, code) => {
    db = makeDb().queue('nguoi_dung', { data });
    supabase.createUserClient.mockReturnValue(db);
    const response = await request(app).post(root).set(auth).send(restaurant);
    expectError(response, status, code);
    expect(db.queries('quan_an')).toHaveLength(0);
  });

  it('cho khách đọc đánh giá, dùng client công khai và phân trang mặc định (BE23 làm tiếp)', async () => {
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
    expectError(response, 401, 'UNAUTHORIZED');
    expect(supabase.createUserClient).not.toHaveBeenCalled();
  });

  it('lấy quán của người gọi theo token và chuyển phân trang thành số', async () => {
    const list = vi.spyOn(restaurants, 'listMyRestaurants').mockResolvedValue({ data: [], meta: {} });
    await request(app).get(mine).set(auth).query({ page: 2, limit: 50, owner_id: 'fake' });
    expect(list).toHaveBeenCalledWith({ userId, accessToken: 'valid-token' }, { page: 2, limit: 50 });
  });
});

describe('BE21 — thông tin quán (kiểm tra đầu vào)', () => {
  beforeEach(() => {
    vi.spyOn(restaurants, 'createRestaurant').mockResolvedValue({});
    vi.spyOn(restaurants, 'updateRestaurant').mockResolvedValue({});
  });

  it('làm sạch văn bản, đặt mặc định và bỏ qua danh tính trong body', async () => {
    const response = await request(app).post(root).set(auth).send({
      ...restaurant,
      name: ' <b>Phở Hòa</b> ',
      address: ' 260C Pasteur ',
      opening_hours: null,
      description: ' <i>Phở bò</i> ',
      user_id: 'fake', owner_id: 'fake', author_id: 'fake'
    });
    expect(response.status).toBe(201);
    expect(restaurants.createRestaurant).toHaveBeenCalledWith({ userId, accessToken: 'valid-token' }, {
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
    expect(response.status).toBe(200);
  });
});

describe('BE21 — định danh, phân trang và giá (kiểm tra đầu vào)', () => {
  beforeEach(() => {
    vi.spyOn(restaurants, 'upsertMenuItem').mockResolvedValue({});
  });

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
    expect(response.status).toBe(200);
  });
});

describe('BE21 — thêm quán', () => {
  const candidate = { ma_quan: 7, ten_quan: 'Phở Hòa Pasteur', dia_chi: '260C Pasteur', distance_metres: 18.4, similarity: 0.6, is_exact: false };

  it('tạo quán cho người gọi, ghi cột DB18 và trả Restaurant với rating rỗng', async () => {
    db.queue('rpc:find_duplicate_restaurants', { data: [] });
    db.queue('quan_an', { data: row({ gio_mo_cua: '06:00–22:00', mo_ta: 'Phở bò' }) });
    const response = await request(app).post(root).set(auth).send({
      ...restaurant, opening_hours: '06:00–22:00', description: 'Phở bò', owner_id: 'fake'
    });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ data: {
      id: 12, name: 'Phở Hòa', address: '260C Pasteur', location: { lat: 10.7868, lng: 106.6915 },
      opening_hours: '06:00–22:00', description: 'Phở bò', status: 'ACTIVE', is_demo: false,
      owner: { id: userId }, rating: { average: null, count: 0 }, created_at: '2026-12-15T02:30:00.000Z'
    } });
    const [insert] = db.queries('quan_an');
    expect(insert.ops[0]).toEqual(['insert', [{
      ma_chu_so_huu: userId, ten_quan: 'Phở Hòa', dia_chi: '260C Pasteur', vi_do: 10.7868, kinh_do: 106.6915,
      gio_mo_cua: '06:00–22:00', mo_ta: 'Phở bò'
    }]]);
    expect(db.rpcCalls('find_duplicate_restaurants')[0].args).toEqual({
      p_lat: 10.7868, p_lng: 106.6915, p_name: 'Phở Hòa', p_exclude_id: null,
      p_radius_metres: 100, p_min_similarity: 0.5
    });
  });

  it('trả 409 RESTAURANT_DUPLICATE_SUSPECTED kèm candidates và không ghi', async () => {
    db.queue('rpc:find_duplicate_restaurants', { data: [candidate] });
    const response = await request(app).post(root).set(auth).send(restaurant);
    expectError(response, 409, 'RESTAURANT_DUPLICATE_SUSPECTED');
    expect(response.body.error.candidates).toEqual([
      { id: 7, name: 'Phở Hòa Pasteur', address: '260C Pasteur', distance_m: 18 }
    ]);
    expect(db.queries('quan_an')).toHaveLength(0);
  });

  it('giới hạn 10 candidates', async () => {
    db.queue('rpc:find_duplicate_restaurants', { data: Array.from({ length: 12 }, (_, i) => ({ ...candidate, ma_quan: i + 1 })) });
    const response = await request(app).post(root).set(auth).send(restaurant);
    expect(response.body.error.candidates).toHaveLength(10);
  });

  it('trùng hệt luôn là RESTAURANT_ALREADY_EXISTS, dù có quán nghi trùng khác', async () => {
    db.queue('rpc:find_duplicate_restaurants', { data: [candidate, { ...candidate, ma_quan: 8, is_exact: true }] });
    const response = await request(app).post(root).set(auth).send(restaurant);
    expectError(response, 409, 'RESTAURANT_ALREADY_EXISTS');
    expect(response.body.error.candidates).toBeUndefined();
    expect(db.queries('quan_an')).toHaveLength(0);
  });

  it('confirm_not_duplicate bỏ qua kiểm tra nghi trùng và vẫn tạo', async () => {
    db.queue('quan_an', { data: row() });
    const response = await request(app).post(root).set(auth).send({ ...restaurant, confirm_not_duplicate: true });
    expect(response.status).toBe(201);
    expect(db.rpcCalls('find_duplicate_restaurants')).toHaveLength(0);
  });

  it('confirm_not_duplicate không vượt qua index quan_an_exact_unique (23505)', async () => {
    db.queue('quan_an', { error: { code: '23505', message: 'duplicate key' } });
    const response = await request(app).post(root).set(auth).send({ ...restaurant, confirm_not_duplicate: true });
    expectError(response, 409, 'RESTAURANT_ALREADY_EXISTS');
  });

  it('trùng hệt với quán HIDDEN (RPC không thấy) vẫn bị index chặn khi tạo', async () => {
    db.queue('rpc:find_duplicate_restaurants', { data: [] });
    db.queue('quan_an', { error: { code: '23505' } });
    expectError(await request(app).post(root).set(auth).send(restaurant), 409, 'RESTAURANT_ALREADY_EXISTS');
  });

  it('lỗi hệ thống không lộ chi tiết DB', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db.queue('rpc:find_duplicate_restaurants', { error: { code: 'PGRST202', message: 'secret function detail' } });
    const response = await request(app).post(root).set(auth).send(restaurant);
    expectError(response, 500, 'INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('secret');
  });

  it('RLS từ chối (42501) trả 403 FORBIDDEN', async () => {
    db.queue('quan_an', { error: { code: '42501' } });
    expectError(await request(app).post(root).set(auth).send({ ...restaurant, confirm_not_duplicate: true }), 403, 'FORBIDDEN');
  });
});

describe('BE21 — sửa quán', () => {
  const put = body => request(app).put(`${root}/12`).set(auth).send({ ...restaurant, ...body });

  it('quán không có hoặc đã DELETED trả 404', async () => {
    db.queue('quan_an', { data: null }, { data: row({ trang_thai: 'DELETED' }) });
    expectError(await put(), 404, 'NOT_FOUND');
    supabase.createUserClient.mockReturnValue(db.queue('nguoi_dung', { data: { trang_thai: 'ACTIVE' } }));
    expectError(await put(), 404, 'NOT_FOUND');
  });

  it('người không phải chủ quán ACTIVE nhận 403 NOT_RESTAURANT_OWNER', async () => {
    db.queue('quan_an', { data: row({ ma_chu_so_huu: 'someone-else' }) });
    expectError(await put(), 403, 'NOT_RESTAURANT_OWNER');
    expect(db.queries('quan_an')).toHaveLength(1);
  });

  it('quán HIDDEN của người khác coi như không tồn tại', async () => {
    db.queue('quan_an', { data: row({ ma_chu_so_huu: 'someone-else', trang_thai: 'HIDDEN' }) });
    expectError(await put(), 404, 'NOT_FOUND');
  });

  it('chủ quán HIDDEN nhận 409 RESTAURANT_NOT_EDITABLE và không ghi', async () => {
    db.queue('quan_an', { data: row({ trang_thai: 'HIDDEN' }) });
    expectError(await put(), 409, 'RESTAURANT_NOT_EDITABLE');
    expect(db.queries('quan_an')).toHaveLength(1);
  });

  it('không đổi tên và vị trí thì không kiểm tra nghi trùng; thay thế toàn bộ, trường tùy chọn thiếu thành null', async () => {
    db.queue('quan_an', { data: row({ gio_mo_cua: 'cũ', mo_ta: 'cũ' }) }, { data: row({ ten_quan: ' Phở Hòa ' }) });
    db.queue('bai_dang', { data: [{ ma_quan: 12, diem_danh_gia: 5 }, { ma_quan: 12, diem_danh_gia: 4 }, { ma_quan: 12, diem_danh_gia: 4 }] });
    const response = await put({ address: 'Địa chỉ mới' });
    expect(response.status).toBe(200);
    expect(response.body.data.rating).toEqual({ average: 4.3, count: 3 });
    expect(has(db.queries('bai_dang')[0], 'not', 'diem_danh_gia', 'is', null)).toBe(true);
    expect(db.rpcCalls('find_duplicate_restaurants')).toHaveLength(0);
    const update = db.queries('quan_an')[1];
    expect(update.ops[0]).toEqual(['update', [{
      ten_quan: 'Phở Hòa', dia_chi: 'Địa chỉ mới', vi_do: 10.7868, kinh_do: 106.6915, gio_mo_cua: null, mo_ta: null
    }]]);
    for (const filter of [['ma_quan', 12], ['ma_chu_so_huu', userId], ['trang_thai', 'ACTIVE']]) {
      expect(has(update, 'eq', ...filter)).toBe(true);
    }
  });

  it.each([
    ['đổi tên', { name: 'Phở Hòa 2' }],
    ['đổi vị trí', { location: { lat: 10.7869, lng: 106.6915 } }]
  ])('%s thì kiểm tra nghi trùng và bỏ qua chính quán này', async (_label, override) => {
    db.queue('quan_an', { data: row() });
    db.queue('rpc:find_duplicate_restaurants', { data: [{ ma_quan: 7, ten_quan: 'Phở Hòa 2', dia_chi: 'x', distance_metres: 30, is_exact: false }] });
    const response = await put(override);
    expectError(response, 409, 'RESTAURANT_DUPLICATE_SUSPECTED');
    expect(db.rpcCalls('find_duplicate_restaurants')[0].args).toMatchObject({ p_exclude_id: 12 });
    expect(db.queries('quan_an')).toHaveLength(1);
  });

  it('đổi tên có confirm_not_duplicate thì lưu mà không hỏi RPC', async () => {
    db.queue('quan_an', { data: row() }, { data: row({ ten_quan: 'Phở Hòa 2' }) });
    db.queue('bai_dang', { data: [] });
    const response = await put({ name: 'Phở Hòa 2', confirm_not_duplicate: true });
    expect(response.status).toBe(200);
    expect(db.rpcCalls('find_duplicate_restaurants')).toHaveLength(0);
  });

  it('đổi sang tên và vị trí trùng hệt quán khác bị index chặn (23505)', async () => {
    db.queue('quan_an', { data: row() }, { error: { code: '23505' } });
    expectError(await put({ confirm_not_duplicate: true, name: 'Quán khác' }), 409, 'RESTAURANT_ALREADY_EXISTS');
  });

  it('quán bị admin ẩn giữa lúc kiểm tra và lúc ghi: trả 409 thay vì ghi đè', async () => {
    db.queue('quan_an', { data: row() }, { data: null }, { data: row({ trang_thai: 'HIDDEN' }) });
    expectError(await put(), 409, 'RESTAURANT_NOT_EDITABLE');
  });
});

describe('BE21 — xóa quán', () => {
  const remove = () => request(app).delete(`${root}/12`).set(auth);

  it('xóa mềm quán ACTIVE của mình, trả 204', async () => {
    db.queue('quan_an', { data: row() }, { data: { ma_quan: 12 } });
    const response = await remove();
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    const update = db.queries('quan_an')[1];
    expect(update.ops[0]).toEqual(['update', [{ trang_thai: 'DELETED' }]]);
    expect(has(update, 'eq', 'trang_thai', 'ACTIVE')).toBe(true);
    expect(has(update, 'eq', 'ma_chu_so_huu', userId)).toBe(true);
  });

  it.each([
    ['không có', { data: null }, 404, 'NOT_FOUND'],
    ['đã DELETED', { data: row({ trang_thai: 'DELETED' }) }, 404, 'NOT_FOUND'],
    ['của người khác', { data: row({ ma_chu_so_huu: 'x' }) }, 403, 'NOT_RESTAURANT_OWNER'],
    ['HIDDEN của mình', { data: row({ trang_thai: 'HIDDEN' }) }, 409, 'RESTAURANT_NOT_EDITABLE']
  ])('quán %s', async (_label, result, status, code) => {
    db.queue('quan_an', result);
    expectError(await remove(), status, code);
    expect(db.queries('quan_an')).toHaveLength(1);
  });

  it('xóa ở tab khác giữa chừng trả 404', async () => {
    db.queue('quan_an', { data: row() }, { data: null }, { data: row({ trang_thai: 'DELETED' }) });
    expectError(await remove(), 404, 'NOT_FOUND');
  });
});

describe('BE21 — thực đơn và giá', () => {
  const put = price => request(app).put(menuItem).set(auth).send({ price });

  it('thêm hoặc cập nhật giá món ACTIVE, trả MenuItem', async () => {
    db.queue('quan_an', { data: row() });
    db.queue('mon_an', { data: { ma_mon: 17, ten_mon: 'Phở bò' } });
    db.queue('thuc_don', { data: { gia_ban: '65000.00', cap_nhat_luc: '2026-12-15T02:30:00.000Z' } });
    const response = await put(65000);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: {
      dish: { id: 17, name: 'Phở bò' }, price: 65000, updated_at: '2026-12-15T02:30:00.000Z'
    } });
    const [upsert] = db.queries('thuc_don');
    expect(upsert.ops[0]).toEqual(['upsert', [{ ma_quan: 12, ma_mon: 17, gia_ban: 65000 }, { onConflict: 'ma_quan,ma_mon' }]]);
    expect(has(db.queries('mon_an')[0], 'eq', 'trang_thai', 'ACTIVE')).toBe(true);
  });

  it('món không tồn tại hoặc không ACTIVE trả 400 tại dishId và không ghi', async () => {
    db.queue('quan_an', { data: row() });
    db.queue('mon_an', { data: null });
    expectValidation(await put(65000), 'dishId');
    expect(db.queries('thuc_don')).toHaveLength(0);
  });

  it.each([
    ['không có', { data: null }, 404, 'NOT_FOUND'],
    ['DELETED', { data: row({ trang_thai: 'DELETED' }) }, 404, 'NOT_FOUND'],
    ['của người khác', { data: row({ ma_chu_so_huu: 'x' }) }, 403, 'NOT_RESTAURANT_OWNER'],
    ['HIDDEN', { data: row({ trang_thai: 'HIDDEN' }) }, 409, 'RESTAURANT_NOT_EDITABLE']
  ])('PUT thực đơn của quán %s', async (_label, result, status, code) => {
    db.queue('quan_an', result);
    expectError(await put(1), status, code);
    expect(db.queries('mon_an')).toHaveLength(0);
    expect(db.queries('thuc_don')).toHaveLength(0);
  });

  it('xóa món khỏi thực đơn trả 204', async () => {
    db.queue('quan_an', { data: row() });
    db.queue('thuc_don', { data: [{ ma_mon: 17 }] });
    const response = await request(app).delete(menuItem).set(auth);
    expect(response.status).toBe(204);
    const [remove] = db.queries('thuc_don');
    expect(has(remove, 'eq', 'ma_quan', 12)).toBe(true);
    expect(has(remove, 'eq', 'ma_mon', 17)).toBe(true);
  });

  it('xóa món không có trong thực đơn trả 404', async () => {
    db.queue('quan_an', { data: row() });
    db.queue('thuc_don', { data: [] });
    expectError(await request(app).delete(menuItem).set(auth), 404, 'NOT_FOUND');
  });

  it.each([
    [{ data: row({ ma_chu_so_huu: 'x' }) }, 403, 'NOT_RESTAURANT_OWNER'],
    [{ data: row({ trang_thai: 'HIDDEN' }) }, 409, 'RESTAURANT_NOT_EDITABLE']
  ])('DELETE thực đơn: %j', async (result, status, code) => {
    db.queue('quan_an', result);
    expectError(await request(app).delete(menuItem).set(auth), status, code);
    expect(db.queries('thuc_don')).toHaveLength(0);
  });
});

describe('BE21 — quán của tôi', () => {
  it('trả quán ACTIVE và HIDDEN của người gọi, mới nhất trước, kèm rating và phân trang', async () => {
    db.queue('quan_an', {
      data: [row({ ma_quan: 13, trang_thai: 'HIDDEN' }), row({ ma_quan: 12, la_du_lieu_mau: true })],
      count: 31
    });
    db.queue('bai_dang', { data: [
      { ma_quan: 12, diem_danh_gia: 5 }, { ma_quan: 12, diem_danh_gia: 4 }
    ] });
    const response = await request(app).get(mine).set(auth).query({ page: 2, limit: 20 });
    expect(response.status).toBe(200);
    expect(response.body.meta).toEqual({ page: 2, limit: 20, total: 31 });
    expect(response.body.data.map(item => [item.id, item.status, item.is_demo, item.rating])).toEqual([
      [13, 'HIDDEN', false, { average: null, count: 0 }],
      [12, 'ACTIVE', true, { average: 4.5, count: 2 }]
    ]);
    const [list] = db.queries('quan_an');
    expect(has(list, 'eq', 'ma_chu_so_huu', userId)).toBe(true);
    expect(has(list, 'in', 'trang_thai', ['ACTIVE', 'HIDDEN'])).toBe(true);
    expect(has(list, 'range', 20, 39)).toBe(true);
    const [reviews] = db.queries('bai_dang');
    expect(has(reviews, 'in', 'ma_quan', [13, 12])).toBe(true);
    expect(has(reviews, 'eq', 'loai_bai', 'REVIEW')).toBe(true);
    expect(has(reviews, 'eq', 'trang_thai', 'PUBLIC')).toBe(true);
    // count và average cùng một tập: bài chưa chấm sao bị loại ngay ở truy vấn.
    expect(has(reviews, 'not', 'diem_danh_gia', 'is', null)).toBe(true);
  });

  it('chưa có quán thì không đọc đánh giá', async () => {
    db.queue('quan_an', { data: [], count: 0 });
    const response = await request(app).get(mine).set(auth);
    expect(response.body).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0 } });
    expect(db.queries('bai_dang')).toHaveLength(0);
  });

  it('lỗi đọc đánh giá trả 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db.queue('quan_an', { data: [row()], count: 1 });
    db.queue('bai_dang', { error: { code: 'XX000' } });
    expectError(await request(app).get(mine).set(auth), 500, 'INTERNAL_ERROR');
  });
});
