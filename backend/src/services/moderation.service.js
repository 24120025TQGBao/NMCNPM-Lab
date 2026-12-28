import { createUserClient, getServiceRoleClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { getCurrentProfile } from './me.service.js';
import { getPaginationRange } from '../utils/pagination.js';

const reportTargets = {
  POST: { table: 'bai_dang', idColumn: 'ma_bai' },
  COMMENT: { table: 'binh_luan', idColumn: 'ma_bl' }
};

function throwDatabaseError(error, notFoundMessage) {
  switch (error.code) {
    case '42501':
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này');
    case 'P0002':
      throw new AppError(404, 'NOT_FOUND', notFoundMessage);
    case '22023':
      throw new AppError(400, 'VALIDATION_ERROR', 'Thao tác hoặc dữ liệu không hợp lệ');
    default:
      throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống');
  }
}

export async function createReport({ userId, accessToken }, { target_type, target_id, reason }) {
  const client = createUserClient(accessToken);
  await getCurrentProfile(client, userId);

  const { table, idColumn } = reportTargets[target_type];
  const notFoundMessage = 'Không tìm thấy nội dung để báo cáo';
  const { data: target, error: targetError } = await client.from(table)
    .select(`${idColumn}, trang_thai`)
    .eq(idColumn, target_id)
    .neq('trang_thai', 'DELETED')
    .maybeSingle();

  if (targetError) throwDatabaseError(targetError, notFoundMessage);
  if (!target || target.trang_thai === 'DRAFT') {
    throw new AppError(404, 'NOT_FOUND', notFoundMessage);
  }

  const { data, error } = await client.from('bao_cao')
    .insert({ ma_nguoi_bao_cao: userId, [idColumn]: target_id, ly_do: reason })
    .select('ma_bao_cao, trang_thai')
    .single();

  if (error?.code === '23505') {
    throw new AppError(409, 'REPORT_ALREADY_EXISTS', 'Bạn đã báo cáo nội dung này');
  }
  if (error?.code === '23503') {
    throw new AppError(404, 'NOT_FOUND', notFoundMessage);
  }
  if (error) throwDatabaseError(error, notFoundMessage);

  return { id: data.ma_bao_cao, target_type, target_id, status: data.trang_thai };
}

async function runModerationRpc(accessToken, name, args, notFoundMessage) {
  const { error } = await createUserClient(accessToken).rpc(name, args);
  if (error) throwDatabaseError(error, notFoundMessage);
}

export async function resolveReport({ accessToken }, id, { decision, reason }) {
  const { error } = await createUserClient(accessToken).rpc('resolve_report', {
    report_id: id,
    decision,
    reason
  });
  if (error?.code === 'P0001' && error.message?.includes('ERR_REPORT_ALREADY_PROCESSED')) {
    throw new AppError(409, 'REPORT_ALREADY_PROCESSED', 'Báo cáo đã được xử lý');
  }
  if (error) throwDatabaseError(error, 'Không tìm thấy báo cáo hoặc nội dung cần ẩn');
  return { id, status: decision };
}

const BAN_FOREVER = '876000h';

async function syncAuthBan(id, status) {
  const { error } = await getServiceRoleClient().auth.admin.updateUserById(id, {
    ban_duration: status === 'LOCKED' ? BAN_FOREVER : 'none'
  });
  if (error) {
    console.error('[MODERATION] auth ban sync failed', error.status ?? error.code);
    throw new AppError(500, 'INTERNAL_ERROR',
      'Đã đổi trạng thái tài khoản nhưng chưa đồng bộ được với hệ thống đăng nhập. Hãy thử lại thao tác này');
  }
}

export async function setAccountStatus({ accessToken }, id, { status, reason }) {
  await runModerationRpc(accessToken, 'set_account_state', {
    user_id: id,
    new_state: status,
    reason
  }, 'Không tìm thấy tài khoản');
  await syncAuthBan(id, status);
  return { id, status };
}

export async function listReports({ accessToken }, { page, limit, status }) {
  const { from, to } = getPaginationRange(page, limit);
  const client = createUserClient(accessToken);
  let query = client.from('bao_cao')
    .select('ma_bao_cao, ma_bai, ma_bl, ly_do, trang_thai, ma_nguoi_bao_cao, ma_nguoi_xu_ly, thoi_diem_xu_ly, ly_do_xu_ly, tao_luc',
      { count: 'exact' })
    .order('tao_luc', { ascending: false })
    .order('ma_bao_cao', { ascending: false });
  if (status) query = query.eq('trang_thai', status);

  const { data, error, count } = await query.range(from, to);
  if (error) throwDatabaseError(error, 'Không tìm thấy báo cáo');

  const authors = { POST: new Map(), COMMENT: new Map() };
  for (const [type, table, idColumn, reportColumn] of [
    ['POST', 'bai_dang', 'ma_bai', 'ma_bai'],
    ['COMMENT', 'binh_luan', 'ma_bl', 'ma_bl']
  ]) {
    const ids = [...new Set((data ?? []).map(row => row[reportColumn]).filter(id => id != null))];
    if (ids.length === 0) continue;
    const { data: targets, error: targetError } = await client.from(table)
      .select(`${idColumn}, ma_tac_gia`)
      .in(idColumn, ids);
    if (targetError) throwDatabaseError(targetError, 'Không đọc được tác giả nội dung');
    for (const target of targets ?? []) authors[type].set(target[idColumn], target.ma_tac_gia);
  }

  return {
    data: (data ?? []).map(row => ({
      id: row.ma_bao_cao,
      target_type: row.ma_bai != null ? 'POST' : 'COMMENT',
      target_id: row.ma_bai ?? row.ma_bl,
      target_author_id: row.ma_bai != null
        ? (authors.POST.get(row.ma_bai) ?? null)
        : (authors.COMMENT.get(row.ma_bl) ?? null),
      reason: row.ly_do,
      status: row.trang_thai,
      reporter_id: row.ma_nguoi_bao_cao,
      resolved_by: row.ma_nguoi_xu_ly,
      resolved_at: row.thoi_diem_xu_ly,
      resolution_reason: row.ly_do_xu_ly,
      created_at: row.tao_luc
    })),
    meta: { page, limit, total: count ?? 0 }
  };
}
