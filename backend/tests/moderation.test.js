import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';

const MEMBER = '11111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const MEMBER_TOKEN = 'member-token';
const ADMIN_TOKEN = 'admin-token';
const reportPath = '/api/reports';
const resolutionPath = '/api/admin/reports/8/resolution';
const statusPath = `/api/admin/users/${MEMBER}/status`;
const reportInput = { target_type: 'POST', target_id: 51, reason: 'Nội dung không phù hợp' };
const resolutionInput = { decision: 'RESOLVED', reason: 'Đã xác minh vi phạm' };
const statusInput = { status: 'LOCKED', reason: 'Vi phạm quy định cộng đồng' };

function setup() {
  const subjectByToken = { [MEMBER_TOKEN]: MEMBER, [ADMIN_TOKEN]: ADMIN };
  const roles = {
    [MEMBER_TOKEN]: { ma_nd: MEMBER, vai_tro: 'USER', trang_thai: 'ACTIVE' },
    [ADMIN_TOKEN]: { ma_nd: ADMIN, vai_tro: 'ADMIN', trang_thai: 'ACTIVE' }
  };
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
    auth: {
      getUser: vi.fn(async token => {
        const id = subjectByToken[token];
        return { data: { user: id ? { id } : null } };
      })
    }
  });

  const target = { ma_bai: 51 };
  const findTarget = vi.fn().mockResolvedValue({ data: target, error: null });
  const targetQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockResolvedValue({ data: [{ ma_bai: 51, ma_bl: 51, ma_tac_gia: MEMBER }], error: null }),
    maybeSingle: findTarget
  };
  const saveReport = vi.fn().mockResolvedValue({ data: { ma_bao_cao: 8, trang_thai: 'PENDING' }, error: null });
  const insert = vi.fn(() => ({ select: () => ({ single: saveReport }) }));
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const listQuery = {};
  for (const name of ['select', 'order', 'eq']) listQuery[name] = vi.fn(() => listQuery);
  listQuery.range = vi.fn().mockResolvedValue({ data: [], error: null, count: 0 });
  const clientFor = vi.spyOn(supabase, 'createUserClient').mockImplementation(token => ({
    rpc: (name, args) => rpc(token, name, args),
    from: table => {
      if (table === 'nguoi_dung') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: roles[token] }) }) }) };
      }
      if (table === 'bao_cao') return { insert, select: listQuery.select };
      if (table === 'bai_dang' || table === 'binh_luan') return targetQuery;
      throw new Error('Unexpected table');
    }
  }));

  const updateUserById = vi.fn().mockResolvedValue({ error: null });
  vi.spyOn(supabase, 'getServiceRoleClient').mockReturnValue({ auth: { admin: { updateUserById } } });

  const app = request(createApp());
  return { app, clientFor, findTarget, insert, rpc, roles, saveReport, targetQuery, updateUserById, listQuery };
}

function send(app, method, path, body, token) {
  const operation = app[method](path).send(body);
  return token ? operation.set('Authorization', `Bearer ${token}`) : operation;
}

describe('report and moderation routes', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['post', reportPath, reportInput],
    ['put', resolutionPath, resolutionInput],
    ['put', statusPath, statusInput]
  ])('requires auth for %s %s', async (method, path, body) => {
    const { app, clientFor } = setup();
    const response = await send(app, method, path, body);
    expect(response).toMatchObject({ status: 401, body: { error: { code: 'UNAUTHORIZED' } } });
    expect(clientFor).not.toHaveBeenCalled();
  });

  it.each([['POST', 'ma_bai'], ['COMMENT', 'ma_bl']])(
    'creates a report for %s under the verified account', async (targetType, column) => {
      const { app, clientFor, insert, targetQuery } = setup();
      const response = await send(app, 'post', reportPath, {
        ...reportInput, target_type: targetType, reason: '  Lý do  ', user_id: ADMIN, ma_nguoi_bao_cao: ADMIN
      }, MEMBER_TOKEN);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ data: { id: 8, target_type: targetType, target_id: 51, status: 'PENDING' } });
      expect(clientFor).toHaveBeenCalledWith(MEMBER_TOKEN);
      expect(targetQuery.eq).toHaveBeenCalledWith(column, 51);
      expect(targetQuery.neq).toHaveBeenCalledWith('trang_thai', 'DELETED');
      expect(insert).toHaveBeenCalledWith({ [column]: 51, ma_nguoi_bao_cao: MEMBER, ly_do: 'Lý do' });
    }
  );

  it.each([{ target_type: 'USER' }, { target_id: '51' }, { target_id: Number.MAX_SAFE_INTEGER + 1 },
    { reason: '  ' }, { reason: 'abc\u0000def' }])('rejects invalid report input %j', async overrides => {
    const { app, clientFor } = setup();
    const response = await send(app, 'post', reportPath, { ...reportInput, ...overrides }, MEMBER_TOKEN);
    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
    expect(clientFor).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing or invisible target and does not insert', async () => {
    const { app, findTarget, insert } = setup();
    findTarget.mockResolvedValue({ data: null, error: null });
    const response = await send(app, 'post', reportPath, reportInput, MEMBER_TOKEN);
    expect(response).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND' } } });
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([MEMBER_TOKEN, ADMIN_TOKEN])('rejects a draft visible to %s without inserting a report', async token => {
    const { app, findTarget, targetQuery, insert } = setup();
    findTarget.mockResolvedValue({ data: { ma_bai: 51, trang_thai: 'DRAFT' }, error: null });
    const response = await send(app, 'post', reportPath, reportInput, token);
    expect(targetQuery.select).toHaveBeenCalledWith('ma_bai, trang_thai');
    expect(response).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND' } } });
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([['23503', 404, 'NOT_FOUND'], ['23505', 409, 'REPORT_ALREADY_EXISTS'], ['XX000', 500, 'INTERNAL_ERROR']])(
    'maps insert error %s without exposing database details', async (code, status, errorCode) => {
      const { app, saveReport } = setup();
      saveReport.mockResolvedValue({ error: { code, message: 'private report text' } });
      const response = await send(app, 'post', reportPath, reportInput, MEMBER_TOKEN);
      expect(response).toMatchObject({ status, body: { error: { code: errorCode } } });
      expect(response.text).not.toContain('private report text');
    }
  );

  it.each([[resolutionPath, resolutionInput], [statusPath, statusInput]])(
    'rejects USER on %s without calling an RPC', async (path, body) => {
      const { app, rpc } = setup();
      const response = await send(app, 'put', path, body, MEMBER_TOKEN);
      expect(response).toMatchObject({ status: 403, body: { error: { code: 'FORBIDDEN' } } });
      expect(rpc).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['/api/admin/reports/9007199254740992/resolution', resolutionInput],
    [resolutionPath, { ...resolutionInput, decision: 'PENDING' }],
    ['/api/admin/users/invalid/status', statusInput],
    [statusPath, { ...statusInput, status: 'BANNED' }]
  ])('validates admin params and body on %s', async (path, body) => {
    const { app, rpc } = setup();
    const response = await send(app, 'put', path, body, ADMIN_TOKEN);
    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(['RESOLVED', 'DISMISSED'])('resolves a report as %s with the admin token', async decision => {
    const { app, rpc } = setup();
    const response = await send(app, 'put', resolutionPath, {
      ...resolutionInput, decision, user_id: MEMBER, ma_nguoi_xu_ly: MEMBER
    }, ADMIN_TOKEN);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { id: 8, status: decision } });
    expect(rpc).toHaveBeenCalledExactlyOnceWith(ADMIN_TOKEN, 'resolve_report', {
      report_id: 8, decision, reason: resolutionInput.reason
    });
  });

  it('locks and unlocks the URL account with the admin token and rechecks member access', async () => {
    const { app, roles, rpc, insert, updateUserById } = setup();
    rpc.mockImplementation(async (_token, _name, args) => {
      roles[MEMBER_TOKEN].trang_thai = args.new_state;
      return { error: null };
    });

    for (const status of ['LOCKED', 'ACTIVE']) {
      const response = await send(app, 'put', statusPath, { ...statusInput, status, user_id: ADMIN }, ADMIN_TOKEN);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ data: { id: MEMBER, status } });
      expect(rpc).toHaveBeenLastCalledWith(ADMIN_TOKEN, 'set_account_state', {
        user_id: MEMBER, new_state: status, reason: statusInput.reason
      });
      expect(updateUserById).toHaveBeenLastCalledWith(MEMBER, {
        ban_duration: status === 'LOCKED' ? '876000h' : 'none'
      });
      const memberResponse = await send(app, 'post', reportPath, reportInput, MEMBER_TOKEN);
      expect(memberResponse.status).toBe(status === 'LOCKED' ? 403 : 201);
      if (status === 'LOCKED') expect(memberResponse.body.error.code).toBe('FORBIDDEN');
    }
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it('returns 500 when the Supabase Auth ban cannot be synchronised, so the admin can retry', async () => {
    const { app, updateUserById } = setup();
    updateUserById.mockResolvedValue({ error: { status: 500 } });
    const response = await send(app, 'put', statusPath, statusInput, ADMIN_TOKEN);
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
  });

  it('lists reports for an admin with pagination and status filter', async () => {
    const { app, listQuery, targetQuery } = setup();
    listQuery.range.mockResolvedValue({
      data: [{ ma_bao_cao: 8, ma_bai: 51, ma_bl: null, ly_do: 'Nội dung không phù hợp', trang_thai: 'PENDING',
        ma_nguoi_bao_cao: MEMBER, ma_nguoi_xu_ly: null, thoi_diem_xu_ly: null, ly_do_xu_ly: null,
        tao_luc: '2026-12-07T01:00:00.000Z' }],
      error: null, count: 1
    });
    const ok = await send(app, 'get', '/api/admin/reports?status=PENDING&page=1&limit=20', undefined, ADMIN_TOKEN);
    expect(ok.status).toBe(200);
    expect(ok.body.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(ok.body.data[0]).toMatchObject({ id: 8, target_type: 'POST', target_id: 51, target_author_id: MEMBER, status: 'PENDING' });
    expect(targetQuery.in).toHaveBeenCalledWith('ma_bai', [51]);
    expect(listQuery.eq).toHaveBeenCalledWith('trang_thai', 'PENDING');
    expect(listQuery.range).toHaveBeenCalledWith(0, 19);
    expect((await send(app, 'get', '/api/admin/reports', undefined, MEMBER_TOKEN)).status).toBe(403);
    expect((await send(app, 'get', '/api/admin/reports')).status).toBe(401);
    expect((await send(app, 'get', '/api/admin/reports?status=BAD', undefined, ADMIN_TOKEN)).status).toBe(400);
  });

  it('uses the target author for resolved POST and COMMENT reports with the same numeric ID', async () => {
    const { app, listQuery, targetQuery } = setup();
    listQuery.range.mockResolvedValue({
      data: [
        { ma_bao_cao: 8, ma_bai: 51, ma_bl: null, trang_thai: 'RESOLVED', ma_nguoi_bao_cao: MEMBER },
        { ma_bao_cao: 9, ma_bai: null, ma_bl: 51, trang_thai: 'RESOLVED', ma_nguoi_bao_cao: ADMIN }
      ],
      error: null, count: 2
    });
    targetQuery.in
      .mockResolvedValueOnce({ data: [{ ma_bai: 51, ma_tac_gia: ADMIN }], error: null })
      .mockResolvedValueOnce({ data: [{ ma_bl: 51, ma_tac_gia: MEMBER }], error: null });

    const response = await send(app, 'get', '/api/admin/reports', undefined, ADMIN_TOKEN);
    expect(response.status).toBe(200);
    expect(response.body.data.map(report => report.target_author_id)).toEqual([ADMIN, MEMBER]);
    expect(targetQuery.in).toHaveBeenNthCalledWith(1, 'ma_bai', [51]);
    expect(targetQuery.in).toHaveBeenNthCalledWith(2, 'ma_bl', [51]);
  });

  it('returns 409 for an authenticated caller without a profile', async () => {
    const { app, roles, rpc } = setup();
    delete roles[ADMIN_TOKEN];
    const response = await send(app, 'put', resolutionPath, resolutionInput, ADMIN_TOKEN);
    expect(response).toMatchObject({ status: 409, body: { error: { code: 'PROFILE_NOT_FOUND' } } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('maps an already processed report to 409', async () => {
    const { app, rpc } = setup();
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'ERR_REPORT_ALREADY_PROCESSED' } });
    const response = await send(app, 'put', resolutionPath, resolutionInput, ADMIN_TOKEN);
    expect(response).toMatchObject({ status: 409, body: { error: { code: 'REPORT_ALREADY_PROCESSED' } } });
  });

  it.each([
    [resolutionPath, resolutionInput, 'P0002', 404, 'NOT_FOUND'],
    [statusPath, statusInput, 'P0002', 404, 'NOT_FOUND'],
    [statusPath, statusInput, '42501', 403, 'FORBIDDEN'],
    [`/api/admin/users/${ADMIN}/status`, statusInput, '22023', 400, 'VALIDATION_ERROR']
  ])('maps database rejection on %s', async (path, body, code, status, errorCode) => {
    const { app, rpc } = setup();
    rpc.mockResolvedValue({ error: { code, message: 'private database detail' } });
    const response = await send(app, 'put', path, body, ADMIN_TOKEN);
    expect(response).toMatchObject({ status, body: { error: { code: errorCode } } });
    expect(response.text).not.toContain('private database detail');
  });
});
