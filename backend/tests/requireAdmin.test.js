import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as supabase from '../src/lib/supabase.js';
import { requireAuth } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requireAdmin } from '../src/middleware/requireAdmin.js';

const USER_ID = '44444444-4444-4444-4444-444444444444';
const TOKEN = 'test-token';

function setup() {
  const getUser = vi.fn().mockResolvedValue({
    data: { user: { id: USER_ID, user_metadata: { vai_tro: 'ADMIN' } } },
    error: null
  });
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({ auth: { getUser } });

  const query = {};
  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.maybeSingle = vi.fn();
  const from = vi.fn(() => query);
  const createUserClient = vi.spyOn(supabase, 'createUserClient').mockReturnValue({ from });

  const handler = vi.fn((_req, res) => res.sendStatus(204));
  const app = express();
  app.use(express.json());
  app.post('/test-admin', requireAuth, requireAdmin, handler);
  app.use(errorHandler);

  return {
    send: () => request(app).post('/test-admin?user_id=another-user&vai_tro=ADMIN'),
    getUser,
    createUserClient,
    from,
    query,
    handler
  };
}

function profile(role, status = 'ACTIVE') {
  return { data: { ma_nd: USER_ID, vai_tro: role, trang_thai: status }, error: null };
}

describe('requireAdmin', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns 401 before reading the profile when no token is provided', async () => {
    const { send, getUser, createUserClient, handler } = setup();

    const response = await send();

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(getUser).not.toHaveBeenCalled();
    expect(createUserClient).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it.each(['invalid', 'expired'])('returns 401 for a %s token', async reason => {
    const { send, getUser, createUserClient, handler } = setup();
    getUser.mockResolvedValue({ data: { user: null }, error: { message: reason } });

    const response = await send().set('Authorization', `Bearer ${TOKEN}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(getUser).toHaveBeenCalledWith(TOKEN);
    expect(createUserClient).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it('checks the verified user ID and rejects a USER despite role claims in the request or token metadata', async () => {
    const { send, createUserClient, from, query, handler } = setup();
    query.maybeSingle.mockResolvedValue(profile('USER'));

    const response = await send()
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ user_id: 'another-user', vai_tro: 'ADMIN' });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Bạn cần quyền quản trị để thực hiện thao tác này' }
    });
    expect(createUserClient).toHaveBeenCalledWith(TOKEN);
    expect(from).toHaveBeenCalledWith('nguoi_dung');
    expect(query.eq.mock.calls).toEqual([['ma_nd', USER_ID]]);
    expect(handler).not.toHaveBeenCalled();
  });

  it('allows an active ADMIN and rejects the same token after the account is locked', async () => {
    const { send, query, handler } = setup();
    query.maybeSingle.mockResolvedValueOnce(profile('ADMIN'));
    query.maybeSingle.mockResolvedValueOnce(profile('ADMIN', 'LOCKED'));

    const allowed = await send().set('Authorization', `Bearer ${TOKEN}`);
    const denied = await send().set('Authorization', `Bearer ${TOKEN}`);

    expect(allowed.status).toBe(204);
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Tài khoản không được phép truy cập' }
    });
    expect(query.maybeSingle).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('returns the standard profile error if the authenticated account has no profile', async () => {
    const { send, query, handler } = setup();
    query.maybeSingle.mockResolvedValue({ data: null, error: null });

    const response = await send().set('Authorization', `Bearer ${TOKEN}`);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PROFILE_NOT_FOUND');
    expect(handler).not.toHaveBeenCalled();
  });

  it('returns a generic 500 on a profile query error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { send, query, handler } = setup();
    query.maybeSingle.mockResolvedValue({ data: null, error: new Error('private database detail') });

    const response = await send().set('Authorization', `Bearer ${TOKEN}`);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Đã xảy ra lỗi hệ thống khi tải hồ sơ' }
    });
    expect(handler).not.toHaveBeenCalled();
  });
});
