import { createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { getPaginationRange } from '../utils/pagination.js';

// Hằng số nghi trùng S4-D2 (docs/api.md mục 10.0). Chỉnh ở đây, không cần sửa hàm SQL.
export const DUPLICATE_RADIUS_METRES = 100;
export const DUPLICATE_MIN_SIMILARITY = 0.5;
const MAX_CANDIDATES = 10;

const RESTAURANT_COLUMNS = 'ma_quan, ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do, gio_mo_cua, mo_ta, trang_thai, la_du_lieu_mau, tao_luc';

function internalError(scope, error) {
  console.error(`[RESTAURANTS SERVICE ERROR - ${scope}]`, error?.code);
  return new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi xử lý quán ăn');
}

const notFound = () => new AppError(404, 'NOT_FOUND', 'Không tìm thấy quán');

// Chuyển lỗi ghi của PostgREST sang lỗi nghiệp vụ.
function writeError(scope, error) {
  if (error.code === '23505') {
    return new AppError(409, 'RESTAURANT_ALREADY_EXISTS', 'Đã có quán trùng tên và vị trí');
  }
  if (error.code === '42501') {
    return new AppError(403, 'FORBIDDEN', 'Tài khoản không được phép thực hiện thao tác này');
  }
  return internalError(scope, error);
}

const round7 = value => Number(value.toFixed(7));

function toRestaurant(row, rating = { average: null, count: 0 }) {
  return {
    id: row.ma_quan,
    name: row.ten_quan,
    address: row.dia_chi,
    location: { lat: Number(row.vi_do), lng: Number(row.kinh_do) },
    opening_hours: row.gio_mo_cua ?? null,
    description: row.mo_ta ?? null,
    status: row.trang_thai,
    is_demo: row.la_du_lieu_mau === true,
    owner: { id: row.ma_chu_so_huu },
    rating,
    created_at: row.tao_luc
  };
}

// rating tính trên một tập duy nhất: bài REVIEW, PUBLIC và có diem_danh_gia. count là số bài
// trong tập đó, average là trung bình (làm tròn 1 chữ số) của chính các bài đó, nên count = 0 thì
// average = null. Tính trong RPC get_restaurant_ratings (migration 20261222000100_be21_restaurants.sql),
// quán chưa có bài nào không có dòng trả về.
async function loadRatings(db, ids) {
  const ratings = new Map();
  if (ids.length === 0) return ratings;
  const { data, error } = await db.rpc('get_restaurant_ratings', { p_ids: ids });
  if (error) throw internalError('loadRatings', error);

  for (const row of data ?? []) {
    ratings.set(row.ma_quan, { average: Number(row.average_rating), count: Number(row.rating_count) });
  }
  return ratings;
}

// Quán phải tồn tại, người gọi là chủ và quán đang ACTIVE (nguyên tắc ở mục 10.0).
async function loadManageableRestaurant(db, userId, id) {
  const { data, error } = await db
    .from('quan_an')
    .select(RESTAURANT_COLUMNS)
    .eq('ma_quan', id)
    .maybeSingle();
  if (error) throw internalError('loadManageableRestaurant', error);

  if (!data || data.trang_thai === 'DELETED') throw notFound();
  if (data.ma_chu_so_huu !== userId) {
    // Quán HIDDEN của người khác coi như không tồn tại.
    if (data.trang_thai === 'HIDDEN') throw notFound();
    throw new AppError(403, 'NOT_RESTAURANT_OWNER', 'Bạn không phải chủ quán này');
  }
  if (data.trang_thai === 'HIDDEN') {
    throw new AppError(409, 'RESTAURANT_NOT_EDITABLE', 'Quán đang bị ẩn nên không thể chỉnh sửa');
  }
  return data;
}

// Ghi có điều kiện (đúng chủ, đang ACTIVE) không khớp dòng nào: trạng thái vừa đổi
// giữa lúc kiểm tra và lúc ghi. Kiểm tra lại để trả đúng mã lỗi.
async function stateChanged(db, userId, id) {
  await loadManageableRestaurant(db, userId, id);
  return notFound();
}

async function assertNotDuplicate(db, input, excludeId = null) {
  const { data, error } = await db.rpc('find_duplicate_restaurants', {
    p_lat: input.location.lat,
    p_lng: input.location.lng,
    p_name: input.name,
    p_exclude_id: excludeId,
    p_radius_metres: DUPLICATE_RADIUS_METRES,
    p_min_similarity: DUPLICATE_MIN_SIMILARITY
  });
  if (error) throw internalError('assertNotDuplicate', error);

  const matches = data ?? [];
  // Trùng hệt không vượt qua được bằng confirm_not_duplicate, kể cả khi chưa gửi cờ này.
  if (matches.some(match => match.is_exact)) {
    throw new AppError(409, 'RESTAURANT_ALREADY_EXISTS', 'Đã có quán trùng tên và vị trí');
  }
  if (matches.length > 0) {
    throw new AppError(
      409,
      'RESTAURANT_DUPLICATE_SUSPECTED',
      'Có thể quán này đã có trên hệ thống',
      undefined,
      {
        candidates: matches.slice(0, MAX_CANDIDATES).map(match => ({
          id: match.ma_quan,
          name: match.ten_quan,
          address: match.dia_chi,
          distance_m: Math.round(match.distance_metres)
        }))
      }
    );
  }
}

function toColumns(input) {
  return {
    ten_quan: input.name,
    dia_chi: input.address,
    vi_do: input.location.lat,
    kinh_do: input.location.lng,
    gio_mo_cua: input.opening_hours ?? null,
    mo_ta: input.description ?? null
  };
}

export async function createRestaurant({ userId, accessToken }, input) {
  const db = createUserClient(accessToken);
  if (!input.confirm_not_duplicate) await assertNotDuplicate(db, input);

  const { data, error } = await db
    .from('quan_an')
    .insert({ ma_chu_so_huu: userId, ...toColumns(input) })
    .select(RESTAURANT_COLUMNS)
    .single();
  if (error) throw writeError('createRestaurant', error);

  return toRestaurant(data);
}

export async function updateRestaurant({ userId, accessToken }, id, input) {
  const db = createUserClient(accessToken);
  const current = await loadManageableRestaurant(db, userId, id);

  const moved = round7(input.location.lat) !== Number(current.vi_do)
    || round7(input.location.lng) !== Number(current.kinh_do);
  if ((moved || input.name !== current.ten_quan.trim()) && !input.confirm_not_duplicate) {
    await assertNotDuplicate(db, input, id);
  }

  const { data, error } = await db
    .from('quan_an')
    .update(toColumns(input))
    .eq('ma_quan', id)
    .eq('ma_chu_so_huu', userId)
    .eq('trang_thai', 'ACTIVE')
    .select(RESTAURANT_COLUMNS)
    .maybeSingle();
  if (error) throw writeError('updateRestaurant', error);
  if (!data) throw await stateChanged(db, userId, id);

  const ratings = await loadRatings(db, [id]);
  return toRestaurant(data, ratings.get(id));
}

export async function deleteRestaurant({ userId, accessToken }, id) {
  const db = createUserClient(accessToken);
  await loadManageableRestaurant(db, userId, id);

  const { data, error } = await db
    .from('quan_an')
    .update({ trang_thai: 'DELETED' })
    .eq('ma_quan', id)
    .eq('ma_chu_so_huu', userId)
    .eq('trang_thai', 'ACTIVE')
    .select('ma_quan')
    .maybeSingle();
  if (error) throw writeError('deleteRestaurant', error);
  if (!data) throw await stateChanged(db, userId, id);
}

export async function upsertMenuItem({ userId, accessToken }, id, dishId, price) {
  const db = createUserClient(accessToken);
  await loadManageableRestaurant(db, userId, id);

  // S4-D1: chỉ món có trong danh mục và đang ACTIVE.
  const { data: dish, error: dishError } = await db
    .from('mon_an')
    .select('ma_mon, ten_mon')
    .eq('ma_mon', dishId)
    .eq('trang_thai', 'ACTIVE')
    .maybeSingle();
  if (dishError) throw internalError('upsertMenuItem.dish', dishError);
  if (!dish) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'dishId', message: 'Món ăn không tồn tại hoặc không còn hoạt động' }
    ]);
  }

  const { data, error } = await db
    .from('thuc_don')
    .upsert({ ma_quan: id, ma_mon: dishId, gia_ban: price }, { onConflict: 'ma_quan,ma_mon' })
    .select('gia_ban, cap_nhat_luc')
    .single();
  if (error) throw writeError('upsertMenuItem', error);

  return {
    dish: { id: dish.ma_mon, name: dish.ten_mon },
    price: Number(data.gia_ban),
    updated_at: data.cap_nhat_luc
  };
}

export async function deleteMenuItem({ userId, accessToken }, id, dishId) {
  const db = createUserClient(accessToken);
  await loadManageableRestaurant(db, userId, id);

  const { data, error } = await db
    .from('thuc_don')
    .delete()
    .eq('ma_quan', id)
    .eq('ma_mon', dishId)
    .select('ma_mon');
  if (error) throw writeError('deleteMenuItem', error);
  if (!data || data.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Món không có trong thực đơn của quán');
  }
}

export async function listMyRestaurants({ userId, accessToken }, { page, limit }) {
  const db = createUserClient(accessToken);
  const { from, to } = getPaginationRange(page, limit);

  const { data, error, count } = await db
    .from('quan_an')
    .select(RESTAURANT_COLUMNS, { count: 'exact' })
    .eq('ma_chu_so_huu', userId)
    .in('trang_thai', ['ACTIVE', 'HIDDEN'])
    .order('tao_luc', { ascending: false })
    .order('ma_quan', { ascending: false })
    .range(from, to);
  if (error) throw internalError('listMyRestaurants', error);

  const rows = data ?? [];
  const ratings = await loadRatings(db, rows.map(row => row.ma_quan));
  return {
    data: rows.map(row => toRestaurant(row, ratings.get(row.ma_quan))),
    meta: { page, limit, total: count ?? 0 }
  };
}

// Đánh giá công khai của một quán ACTIVE (docs/api.md mục 10.7). Điểm trung bình, số bài và
// phân bố sao tính ngay trong RPC get_public_reviews. RPC trả null khi quán không ACTIVE.
export async function listRestaurantReviews(client, id, { page, limit }) {
  const { data, error } = await client.rpc('get_public_reviews', {
    p_restaurant_id: id,
    p_limit: limit,
    p_offset: (page - 1) * limit
  });
  if (error) throw internalError('listRestaurantReviews', error);
  if (!data) throw notFound();

  return {
    data: data.data ?? [],
    meta: { page, limit, total: Number(data.total) },
    summary: data.summary
  };
}
