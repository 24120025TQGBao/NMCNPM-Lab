import { createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { getCurrentProfile } from './me.service.js';

function throwProfileError(error) {
  switch (error.code) {
    case '42501':
      throw new AppError(403, 'FORBIDDEN', 'Tài khoản không được phép truy cập');
    case 'P0002':
      throw new AppError(409, 'PROFILE_NOT_FOUND', 'Chưa có hồ sơ người dùng');
    case '22023':
    case '23503':
    case '23505':
      throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu hồ sơ hoặc danh sách dị ứng không hợp lệ');
    default:
      throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi truy cập hồ sơ');
  }
}

async function withIngredientNames(client, restrictions) {
  const ids = restrictions.ingredient_restrictions.map(item => item.ingredient_id);
  if (ids.length === 0) return restrictions;

  const { data, error } = await client.from('nguyen_lieu')
    .select('ma_nl, ten_nl')
    .in('ma_nl', ids);
  if (error) throwProfileError(error);
  if (!Array.isArray(data)) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Không đọc được tên nguyên liệu');
  }
  const names = new Map(data.map(ingredient => [Number(ingredient.ma_nl), ingredient.ten_nl]));
  if (ids.some(id => !names.has(id))) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Không đọc được tên nguyên liệu');
  }

  return {
    ...restrictions,
    ingredient_restrictions: restrictions.ingredient_restrictions.map(item => ({
      ...item,
      name: names.get(item.ingredient_id)
    }))
  };
}

export async function getOwnProfile({ accessToken, userId }) {
  const account = await getCurrentProfile(createUserClient(accessToken), userId,
    'ten_hien_thi, anh_dai_dien, trang_thai, ho_so_an_uong(ghi_chu_an_uong)');
  if (!account.ho_so_an_uong) {
    throw new AppError(409, 'PROFILE_NOT_FOUND', 'Chưa có hồ sơ ăn uống');
  }
  return {
    display_name: account.ten_hien_thi,
    avatar_url: account.anh_dai_dien,
    dietary_notes: account.ho_so_an_uong.ghi_chu_an_uong
  };
}

export async function updateOwnProfile({ accessToken }, { display_name, avatar_url, dietary_notes }) {
  const { error } = await createUserClient(accessToken).rpc('update_own_profile', {
    p_display_name: display_name,
    p_avatar_url: avatar_url,
    p_dietary_notes: dietary_notes
  });
  if (error) throwProfileError(error);
  return { display_name, avatar_url, dietary_notes };
}

export async function getOwnAllergies({ accessToken, userId }) {
  const client = createUserClient(accessToken);
  await getCurrentProfile(client, userId);
  const { data, error } = await client.rpc('get_own_allergies', {}, { get: true });
  if (error) throwProfileError(error);
  if (!data) throw new AppError(409, 'PROFILE_NOT_FOUND', 'Chưa có hồ sơ ăn uống');
  return withIngredientNames(client, data);
}

export async function replaceOwnAllergies({ accessToken }, { allergy_group_ids, ingredient_restrictions }) {
  const client = createUserClient(accessToken);
  const { error } = await client.rpc('replace_own_allergies', {
    p_group_ids: allergy_group_ids,
    p_ingredient_restrictions: ingredient_restrictions
  });
  if (error) throwProfileError(error);
  return withIngredientNames(client, {
    allergy_group_ids: allergy_group_ids.toSorted((a, b) => a - b),
    ingredient_restrictions: ingredient_restrictions.toSorted((a, b) => a.ingredient_id - b.ingredient_id)
  });
}
