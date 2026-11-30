import { createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { getCurrentProfile } from './me.service.js';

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
    .select(idColumn)
    .eq(idColumn, target_id)
    .neq('trang_thai', 'DELETED')
    .maybeSingle();

  if (targetError) throwDatabaseError(targetError, notFoundMessage);
  if (!target) throw new AppError(404, 'NOT_FOUND', notFoundMessage);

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
  await runModerationRpc(accessToken, 'resolve_report', {
    report_id: id,
    decision,
    reason
  }, 'Không tìm thấy báo cáo đang chờ xử lý hoặc nội dung cần ẩn');
  return { id, status: decision };
}

export async function setAccountStatus({ accessToken }, id, { status, reason }) {
  await runModerationRpc(accessToken, 'set_account_state', {
    user_id: id,
    new_state: status,
    reason
  }, 'Không tìm thấy tài khoản');
  return { id, status };
}
