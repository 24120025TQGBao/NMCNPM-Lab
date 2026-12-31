import { createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { mapDishAttributeRow } from '../utils/dishAttributes.js';
import { getCurrentProfile } from './me.service.js';

function throwPreferencesError(context, error) {
  switch (error?.code) {
    case '42501':
      throw new AppError(403, 'FORBIDDEN', 'Tài khoản không được phép truy cập sở thích ăn uống');
    case 'P0002':
      throw new AppError(409, 'PROFILE_NOT_FOUND', 'Chưa có hồ sơ người dùng');
    case '22023':
    case '23503':
    case '23505':
      throw new AppError(400, 'VALIDATION_ERROR', 'Danh sách sở thích ăn uống không hợp lệ');
    default:
      console.error(`[PREFERENCES SERVICE ERROR] ${context}`, error);
      throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi xử lý sở thích ăn uống');
  }
}

async function loadAttributesByIds(client, ids) {
  if (ids.length === 0) return { byId: new Map(), rawCount: 0 };

  const { data, error } = await client
    .from('thuoc_tinh_mon')
    .select('ma_tt, nhom_tt, gia_tri')
    .in('ma_tt', ids);

  if (error) throwPreferencesError('loadAttributesByIds', error);
  if (!Array.isArray(data)) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Không đọc được danh mục thuộc tính món');
  }

  const byId = new Map();
  for (const row of data) {
    const mapped = mapDishAttributeRow(row);
    if (mapped) {
      byId.set(mapped.id, mapped);
    }
  }
  return { byId, rawCount: data.length };
}

export async function getOwnPreferences({ accessToken, userId }) {
  const client = createUserClient(accessToken);
  await getCurrentProfile(client, userId);

  const { data: rows, error } = await client
    .from('so_thich_nguoi_dung')
    .select('ma_tt')
    .eq('ma_nd', userId);

  if (error) throwPreferencesError('getOwnPreferences', error);
  if (!Array.isArray(rows)) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Không đọc được sở thích ăn uống');
  }

  const savedIds = [...new Set(
    rows.map(row => Number(row.ma_tt)).filter(id => Number.isSafeInteger(id) && id > 0)
  )].sort((a, b) => a - b);

  if (savedIds.length === 0) {
    return { attribute_ids: [], attributes: [] };
  }

  const { byId, rawCount } = await loadAttributesByIds(client, savedIds);
  if (rawCount < savedIds.length) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Không đọc được thông tin thuộc tính sở thích');
  }

  const attributes = savedIds
    .map(id => byId.get(id))
    .filter(Boolean);

  return {
    attribute_ids: attributes.map(item => item.id),
    attributes
  };
}

export async function replaceOwnPreferences({ accessToken, userId }, { attribute_ids }) {
  const client = createUserClient(accessToken);
  await getCurrentProfile(client, userId);

  const sortedIds = [...attribute_ids].sort((a, b) => a - b);
  const { byId } = await loadAttributesByIds(client, sortedIds);

  const invalidIds = sortedIds.filter(id => !byId.has(id));
  if (invalidIds.length > 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Danh sách sở thích chứa thuộc tính không tồn tại hoặc không hợp lệ',
      [{ field: 'attribute_ids', message: 'Mã thuộc tính không tồn tại hoặc không thuộc loại món/khẩu vị' }]
    );
  }

  const { data: existingRows, error: existingError } = await client
    .from('so_thich_nguoi_dung')
    .select('ma_tt')
    .eq('ma_nd', userId);

  if (existingError) throwPreferencesError('readExistingPreferences', existingError);
  if (!Array.isArray(existingRows)) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Không đọc được sở thích hiện tại');
  }

  const existingSet = new Set(
    existingRows.map(row => Number(row.ma_tt)).filter(id => Number.isSafeInteger(id) && id > 0)
  );
  const desiredSet = new Set(sortedIds);

  const toInsert = sortedIds.filter(id => !existingSet.has(id));
  const toDelete = [...existingSet].filter(id => !desiredSet.has(id));

  if (toInsert.length > 0) {
    const { error: insertError } = await client
      .from('so_thich_nguoi_dung')
      .insert(toInsert.map(id => ({ ma_nd: userId, ma_tt: id })));

    if (insertError) throwPreferencesError('insertPreferences', insertError);
  }

  if (toDelete.length > 0) {
    const { error: deleteError } = await client
      .from('so_thich_nguoi_dung')
      .delete()
      .eq('ma_nd', userId)
      .in('ma_tt', toDelete);

    if (deleteError) {
      if (toInsert.length > 0) {
        await client
          .from('so_thich_nguoi_dung')
          .delete()
          .eq('ma_nd', userId)
          .in('ma_tt', toInsert);
      }
      throwPreferencesError('deletePreferences', deleteError);
    }
  }

  const attributes = sortedIds.map(id => byId.get(id));
  return {
    attribute_ids: sortedIds,
    attributes
  };
}
