import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabaseLib from '../src/lib/supabase.js';

const USER_ID = '44444444-4444-4444-4444-444444444444';
const AUTH = { Authorization: 'Bearer valid-token' };
const ACTIVE_PROFILE = {
  ma_nd: USER_ID,
  ten_hien_thi: 'Minh',
  anh_dai_dien: null,
  vai_tro: 'USER',
  trang_thai: 'ACTIVE'
};

function mockAuth(user = { id: USER_ID }, error = null) {
  return vi.spyOn(supabaseLib, 'getAnonClient').mockReturnValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user }, error })
    }
  });
}

function mockUserClient({
  profileResult = { data: ACTIVE_PROFILE, error: null },
  savedDishesResult = { data: [], error: null },
  dishLookupResult = { data: { ma_mon: 12, ten_mon: 'Canh chua cá lóc', hinh_anh: null }, error: null },
  insertResult = { data: null, error: null },
  deleteResult = { data: null, error: null }
} = {}) {
  const rpc = vi.fn().mockResolvedValue(savedDishesResult);

  const profileQuery = {};
  profileQuery.select = vi.fn(() => profileQuery);
  profileQuery.eq = vi.fn(() => profileQuery);
  profileQuery.maybeSingle = vi.fn().mockResolvedValue(profileResult);

  const dishQuery = {};
  dishQuery.select = vi.fn(() => dishQuery);
  dishQuery.eq = vi.fn(() => dishQuery);
  dishQuery.maybeSingle = vi.fn().mockResolvedValue(dishLookupResult);

  const deleteEqCalls = [];
  const deleteQuery = {
    eq: vi.fn((col, val) => {
      deleteEqCalls.push([col, val]);
      return deleteEqCalls.length >= 2 ? Promise.resolve(deleteResult) : deleteQuery;
    })
  };

  const favoriteQuery = {
    insert: vi.fn().mockResolvedValue(insertResult),
    delete: vi.fn(() => deleteQuery)
  };

  const from = vi.fn(table => {
    if (table === 'nguoi_dung') return profileQuery;
    if (table === 'mon_an') return dishQuery;
    if (table === 'mon_yeu_thich') return favoriteQuery;
    throw new Error(`Unexpected table: ${table}`);
  });

  const spy = vi.spyOn(supabaseLib, 'createUserClient').mockReturnValue({ rpc, from });
  return { spy, rpc, from, profileQuery, dishQuery, favoriteQuery, deleteQuery, deleteEqCalls };
}

describe('FS01: /api/me/saved-dishes', () => {
  let app;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app = createApp();
  });

  describe('GET /api/me/saved-dishes', () => {
    it('trả 401 UNAUTHORIZED khi không có token và không gọi DB', async () => {
      const { spy } = mockUserClient();
      const res = await request(app).get('/api/me/saved-dishes');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(spy).not.toHaveBeenCalled();
    });

    it('trả 403 FORBIDDEN khi tài khoản bị khóa và không gọi RPC saved_dishes', async () => {
      mockAuth();
      const { rpc } = mockUserClient({
        profileResult: { data: { ...ACTIVE_PROFILE, trang_thai: 'LOCKED' }, error: null }
      });

      const res = await request(app).get('/api/me/saved-dishes').set(AUTH);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('trả 409 PROFILE_NOT_FOUND khi tài khoản chưa có hồ sơ', async () => {
      mockAuth();
      const { rpc } = mockUserClient({
        profileResult: { data: null, error: null }
      });

      const res = await request(app).get('/api/me/saved-dishes').set(AUTH);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('trả danh sách món đã lưu gồm cả món đã bị xóa/ẩn (unavailable=true, name/image_url=null) và không trùng', async () => {
      mockAuth();
      const { rpc, profileQuery } = mockUserClient({
        savedDishesResult: {
          data: [
            { ma_mon: 12, ten_mon: 'Canh chua cá lóc', hinh_anh: 'https://img.example/12.jpg', khong_con_kha_dung: false },
            { ma_mon: 12, ten_mon: 'Canh chua cá lóc', hinh_anh: 'https://img.example/12.jpg', khong_con_kha_dung: false },
            { ma_mon: 99, ten_mon: 'Món bị ẩn nhưng admin thấy', hinh_anh: 'https://img.example/99.jpg', khong_con_kha_dung: true }
          ],
          error: null
        }
      });

      const res = await request(app)
        .get('/api/me/saved-dishes?user_id=other-user&ma_nd=other-user')
        .set(AUTH);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        data: [
          { dish_id: 12, name: 'Canh chua cá lóc', image_url: 'https://img.example/12.jpg', unavailable: false },
          { dish_id: 99, name: null, image_url: null, unavailable: true }
        ]
      });
      expect(rpc).toHaveBeenCalledWith('saved_dishes');
      expect(profileQuery.eq).toHaveBeenCalledWith('ma_nd', USER_ID);
    });

    it('trả 200 với mảng rỗng khi chưa lưu món nào', async () => {
      mockAuth();
      mockUserClient({ savedDishesResult: { data: [], error: null } });

      const res = await request(app).get('/api/me/saved-dishes').set(AUTH);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: [] });
    });

    it('trả 500 INTERNAL_ERROR và không lộ lỗi SQL khi RPC thất bại', async () => {
      mockAuth();
      mockUserClient({ savedDishesResult: { data: null, error: { message: 'secret sql error' } } });

      const res = await request(app).get('/api/me/saved-dishes').set(AUTH);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('secret sql error');
    });
  });

  describe('PUT /api/me/saved-dishes/:dishId', () => {
    it('trả 401 UNAUTHORIZED khi khách chưa đăng nhập', async () => {
      const { spy } = mockUserClient();
      const res = await request(app).put('/api/me/saved-dishes/12');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(spy).not.toHaveBeenCalled();
    });

    it('trả 403 FORBIDDEN khi tài khoản bị khóa', async () => {
      mockAuth();
      const { favoriteQuery } = mockUserClient({
        profileResult: { data: { ...ACTIVE_PROFILE, trang_thai: 'LOCKED' }, error: null }
      });

      const res = await request(app).put('/api/me/saved-dishes/12').set(AUTH);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(favoriteQuery.insert).not.toHaveBeenCalled();
    });

    it.each(['0', '-1', '01', '1.5', 'abc', '11111111-1111-1111-1111-111111111111'])(
      'trả 400 VALIDATION_ERROR khi dishId không hợp lệ (%s)',
      async invalidId => {
        mockAuth();
        const { favoriteQuery } = mockUserClient();

        const res = await request(app).put(`/api/me/saved-dishes/${invalidId}`).set(AUTH);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(res.body.error.details.map(d => d.field)).toContain('dishId');
        expect(favoriteQuery.insert).not.toHaveBeenCalled();
      }
    );

    it('trả 404 NOT_FOUND khi món không tồn tại hoặc không còn ACTIVE', async () => {
      mockAuth();
      const { dishQuery, favoriteQuery } = mockUserClient({
        dishLookupResult: { data: null, error: null }
      });

      const res = await request(app).put('/api/me/saved-dishes/999').set(AUTH);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(dishQuery.eq).toHaveBeenCalledWith('ma_mon', 999);
      expect(dishQuery.eq).toHaveBeenCalledWith('trang_thai', 'ACTIVE');
      expect(favoriteQuery.insert).not.toHaveBeenCalled();
    });

    it('lưu món mới thành công trả 201 và luôn dùng userId từ token (bỏ qua ma_nd/user_id trong body)', async () => {
      mockAuth();
      const { favoriteQuery } = mockUserClient({
        dishLookupResult: { data: { ma_mon: 12, ten_mon: 'Canh chua cá lóc', hinh_anh: null }, error: null },
        insertResult: { data: null, error: null }
      });

      const res = await request(app)
        .put('/api/me/saved-dishes/12')
        .set(AUTH)
        .send({ user_id: 'hacker-id', ma_nd: 'hacker-id' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        data: { dish_id: 12, name: 'Canh chua cá lóc', image_url: null, unavailable: false }
      });
      expect(favoriteQuery.insert).toHaveBeenCalledWith({ ma_nd: USER_ID, ma_mon: 12 });
    });

    it('QĐ 1.6: lưu trùng món (mã 23505) là idempotent, trả 200 và không tạo bản ghi thứ hai', async () => {
      mockAuth();
      mockUserClient({
        dishLookupResult: { data: { ma_mon: 12, ten_mon: 'Canh chua cá lóc', hinh_anh: null }, error: null },
        insertResult: { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
      });

      const res = await request(app).put('/api/me/saved-dishes/12').set(AUTH);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        data: { dish_id: 12, name: 'Canh chua cá lóc', image_url: null, unavailable: false }
      });
    });

    it('trả 403 FORBIDDEN khi RLS từ chối thao tác lưu (42501)', async () => {
      mockAuth();
      mockUserClient({
        insertResult: { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } }
      });

      const res = await request(app).put('/api/me/saved-dishes/12').set(AUTH);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('trả 500 INTERNAL_ERROR không lộ chi tiết khi DB lỗi', async () => {
      mockAuth();
      mockUserClient({
        insertResult: { data: null, error: { code: 'XX000', message: 'internal pg detail' } }
      });

      const res = await request(app).put('/api/me/saved-dishes/12').set(AUTH);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('internal pg detail');
    });
  });

  describe('DELETE /api/me/saved-dishes/:dishId', () => {
    it('trả 401 UNAUTHORIZED khi không có token', async () => {
      const { spy } = mockUserClient();
      const res = await request(app).delete('/api/me/saved-dishes/12');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(spy).not.toHaveBeenCalled();
    });

    it('trả 403 FORBIDDEN khi tài khoản bị khóa', async () => {
      mockAuth();
      const { favoriteQuery } = mockUserClient({
        profileResult: { data: { ...ACTIVE_PROFILE, trang_thai: 'LOCKED' }, error: null }
      });

      const res = await request(app).delete('/api/me/saved-dishes/12').set(AUTH);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(favoriteQuery.delete).not.toHaveBeenCalled();
    });

    it.each(['0', '-5', 'abc', '01'])('trả 400 VALIDATION_ERROR khi dishId không hợp lệ (%s)', async invalidId => {
      mockAuth();
      const { favoriteQuery } = mockUserClient();

      const res = await request(app).delete(`/api/me/saved-dishes/${invalidId}`).set(AUTH);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(favoriteQuery.delete).not.toHaveBeenCalled();
    });

    it('QĐ 1.6: bỏ lưu trả 204 kể cả khi món đã bị xóa/ẩn (không truy vấn mon_an)', async () => {
      mockAuth();
      const { from, favoriteQuery, deleteEqCalls } = mockUserClient({
        deleteResult: { data: null, error: null }
      });

      const res = await request(app).delete('/api/me/saved-dishes/99').set(AUTH);

      expect(res.status).toBe(204);
      expect(favoriteQuery.delete).toHaveBeenCalledTimes(1);
      expect(deleteEqCalls).toEqual([
        ['ma_nd', USER_ID],
        ['ma_mon', 99]
      ]);
      expect(from).not.toHaveBeenCalledWith('mon_an');
    });

    it('trả 403 FORBIDDEN khi RLS từ chối xóa (42501)', async () => {
      mockAuth();
      mockUserClient({
        deleteResult: { data: null, error: { code: '42501', message: 'rls denied' } }
      });

      const res = await request(app).delete('/api/me/saved-dishes/99').set(AUTH);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('trả 500 INTERNAL_ERROR không lộ chi tiết khi DB lỗi', async () => {
      mockAuth();
      mockUserClient({
        deleteResult: { data: null, error: { code: 'XX000', message: 'secret delete error' } }
      });

      const res = await request(app).delete('/api/me/saved-dishes/99').set(AUTH);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('secret delete error');
    });
  });
});
