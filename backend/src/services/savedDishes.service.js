import { createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';

function mapSavedDishRow(row) {
  const unavailable = Boolean(row.khong_con_kha_dung);
  return {
    dish_id: Number(row.ma_mon),
    name: unavailable ? null : (row.ten_mon ?? null),
    image_url: unavailable ? null : (row.hinh_anh ?? null),
    unavailable
  };
}

function mapActiveDish(dish) {
  return {
    dish_id: Number(dish.ma_mon),
    name: dish.ten_mon ?? null,
    image_url: dish.hinh_anh ?? null,
    unavailable: false
  };
}

export async function listSavedDishes({ accessToken }) {
  const userClient = createUserClient(accessToken);
  const { data, error } = await userClient.rpc('saved_dishes');

  if (error) {
    if (error.code === '42501') {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xem danh sách món đã lưu');
    }
    console.error('[SAVED DISHES SERVICE ERROR - listSavedDishes]', error);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi tải danh sách món đã lưu');
  }

  const rows = Array.isArray(data) ? data : [];
  const seen = new Set();
  const items = [];
  for (const row of rows) {
    const item = mapSavedDishRow(row);
    if (!seen.has(item.dish_id)) {
      seen.add(item.dish_id);
      items.push(item);
    }
  }

  return items;
}

export async function saveDish({ accessToken, userId, dishId }) {
  const userClient = createUserClient(accessToken);

  const { data: dish, error: dishError } = await userClient
    .from('mon_an')
    .select('ma_mon, ten_mon, hinh_anh')
    .eq('ma_mon', dishId)
    .eq('trang_thai', 'ACTIVE')
    .maybeSingle();

  if (dishError) {
    console.error('[SAVED DISHES SERVICE ERROR - saveDish lookup]', dishError);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi kiểm tra món ăn');
  }

  if (!dish) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy món ăn');
  }

  const { error: insertError } = await userClient
    .from('mon_yeu_thich')
    .insert({ ma_nd: userId, ma_mon: dishId });

  const item = mapActiveDish(dish);

  if (insertError) {
    if (insertError.code === '23505') {
      return { created: false, item };
    }
    if (insertError.code === '23503') {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy món ăn');
    }
    if (insertError.code === '42501') {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền lưu món ăn này');
    }
    console.error('[SAVED DISHES SERVICE ERROR - saveDish insert]', insertError);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi lưu món yêu thích');
  }

  return { created: true, item };
}

export async function removeSavedDish({ accessToken, userId, dishId }) {
  const userClient = createUserClient(accessToken);

  // QĐ 1.6: vẫn cho phép bỏ lưu dù món đã bị ẩn/xóa; RLS đảm bảo chỉ xóa bản ghi của chính mình.
  const { error } = await userClient
    .from('mon_yeu_thich')
    .delete()
    .eq('ma_nd', userId)
    .eq('ma_mon', dishId);

  if (error) {
    if (error.code === '42501') {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền bỏ lưu món ăn này');
    }
    console.error('[SAVED DISHES SERVICE ERROR - removeSavedDish]', error);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi bỏ lưu món yêu thích');
  }
}
