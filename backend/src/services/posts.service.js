import { getAnonClient, createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { hasPrimaryIngredient, primaryIngredientRequiredError } from '../utils/primaryIngredient.js';
import { parsePostUpdate } from '../schemas/posts.schema.js';
import { getCurrentProfile } from './me.service.js';

// Danh sách bài viết công khai. type = REVIEW lấy bài đánh giá của mọi quán ACTIVE
// (RPC get_public_reviews, p_restaurant_id NULL); mặc định RECIPE giữ đường cũ.
export async function listPosts({
  page = 1,
  limit = 20,
  type = 'RECIPE'
}) {
  const review = type === 'REVIEW';
  const { data, error } = await getAnonClient().rpc(
    review ? 'get_public_reviews' : 'get_public_posts',
    review
      ? { p_restaurant_id: null, p_limit: limit, p_offset: (page - 1) * limit }
      : { p_page: page, p_limit: limit }
  );

  if (error || !data) {
    console.error('[POSTS SERVICE ERROR - listPosts]', error);

    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Đã xảy ra lỗi hệ thống khi tải danh sách bài viết'
    );
  }

  return {
    // Bài RECIPE đọc từ RPC cũ (không sửa) nên backend tự gắn type; REVIEW đã có type từ RPC mới.
    data: (data.data ?? []).map(post => (review ? post : { ...post, type: 'RECIPE' })),
    meta: {
      page,
      limit,
      total: Number(data.total)
    }
  };
}

// Chi tiết bài viết công khai.
// Có token thì sử dụng User Client để đọc my_reaction.
export async function getPostById(id, accessToken) {
  const client = accessToken
    ? createUserClient(accessToken)
    : getAnonClient();

  // RECIPE trước (đường cũ, nhiều bài nhất); không phải RECIPE thì thử bài đánh giá quán.
  // get_public_post không sửa nên không trả được bài REVIEW (docs/api.md mục 10.6).
  let { data, error } = await client.rpc('get_public_post', { p_id: id });
  let recipe = !error && Boolean(data);
  if (!error && !data) {
    ({ data, error } = await client.rpc('get_public_review', { p_post_id: id }));
  }

  // get_public_post chưa trả sua_luc: đọc thêm để trả edited_at (mục 10.6, "mọi bài").
  let editedAt = null;
  if (!error && recipe) {
    const edit = await client
      .from('bai_dang')
      .select('sua_luc')
      .eq('ma_bai', id)
      .maybeSingle();
    error = edit.error;
    // Không còn đọc được: bài vừa bị ẩn hoặc xóa giữa hai lần đọc, coi như không tồn tại.
    if (!error && !edit.data) data = null;
    editedAt = edit.data?.sua_luc ?? null;
  }

  if (error) {
    console.error('[POSTS SERVICE ERROR - getPostById]', error);

    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Đã xảy ra lỗi hệ thống khi lấy chi tiết bài viết'
    );
  }

  if (!data) {
    throw new AppError(
      404,
      'NOT_FOUND',
      'Không tìm thấy bài viết'
    );
  }

  return recipe ? { ...data, type: 'RECIPE', edited_at: editedAt } : data;
}

// Lấy danh sách bình luận công khai.
export async function listPostComments({
  postId,
  page = 1,
  limit = 20
}) {
  const { data, error } = await getAnonClient().rpc(
    'get_public_post_comments',
    {
      p_post_id: postId,
      p_page: page,
      p_limit: limit
    }
  );

  if (error) {
    console.error(
      '[POSTS SERVICE ERROR - listPostComments]',
      error
    );

    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Đã xảy ra lỗi hệ thống khi tải bình luận'
    );
  }

  if (data == null) {
    throw new AppError(
      404,
      'NOT_FOUND',
      'Không tìm thấy bài viết'
    );
  }

  return {
    data: data.data ?? [],
    meta: {
      page,
      limit,
      total: Number(data.total)
    }
  };
}

const postNotFound = () => new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài viết');
const notOwner = () => new AppError(403, 'NOT_POST_OWNER', 'Bạn không phải tác giả bài viết');
const notEditable = () => new AppError(409, 'POST_NOT_EDITABLE', 'Bài viết đang bị ẩn, không thể sửa hoặc xóa');
const invalidField = (field, message) =>
  new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ field, message }]);
const dishChanged = () => invalidField('dish_id', 'Không được đổi món ăn của bài công thức');

// Ánh xạ mã lỗi do các RPC tạo, sửa công thức và create_review_post ném ra sang lỗi theo contract.
export const RPC_ERRORS = {
  ERR_POST_NOT_FOUND: postNotFound,
  ERR_NOT_OWNER: notOwner,
  ERR_NOT_EDITABLE: notEditable,
  ERR_RECIPE_SHARED: () => new AppError(
    409, 'POST_NOT_EDITABLE', 'Công thức này đang được bài viết khác sử dụng, không sửa được'
  ),
  ERR_DISH_CHANGED: dishChanged,
  ERR_VALIDATION: () => new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ'),
  ERR_UNAUTHORIZED: () => new AppError(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập để thực hiện thao tác này'),
  ERR_FORBIDDEN: () => new AppError(403, 'FORBIDDEN', 'Tài khoản không có quyền đăng bài'),
  ERR_PRIMARY_INGREDIENT_REQUIRED: primaryIngredientRequiredError,
  ERR_INGREDIENT_ROLE_INVALID: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ingredients', message: 'Vai trò phải là PRIMARY hoặc SECONDARY' }
    ]),
  ERR_DISH_NOT_FOUND: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'dish_id', message: 'Món ăn không tồn tại' }
    ]),
  ERR_RESTAURANT_NOT_FOUND: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'restaurant_id', message: 'Quán không tồn tại hoặc không còn hoạt động' }
    ]),
  ERR_RATING_INVALID: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'rating', message: 'Số sao (rating) phải là số nguyên từ 1 đến 5' }
    ]),
  ERR_INGREDIENT_NOT_FOUND: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ingredients', message: 'Có nguyên liệu (ingredient_id) không tồn tại' }
    ]),
  ERR_INGREDIENT_DUPLICATE: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ingredients', message: 'Nguyên liệu bị trùng trong cùng công thức' }
    ])
};

function recipeParams(input) {
  return {
    p_dish_id: input.dish_id,
    p_title: input.title,
    p_content: input.content ?? null,
    p_ingredients: input.ingredients,
    p_steps: input.steps
  };
}

async function saveRecipe(client, rpc, params) {
  const { data, error } = await client.rpc(rpc, params);
  if (error) {
    const key = Object.keys(RPC_ERRORS).find(k => error.message?.includes(k));
    if (key) throw RPC_ERRORS[key]();
    const operation = rpc === 'create_post_with_recipe' ? 'createPost' : 'updatePost';
    console.error(`[POSTS SERVICE ERROR - ${operation}]`, error.code);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi lưu bài viết');
  }

  return data;
}

export async function createPost({ accessToken, input }) {
  return saveRecipe(createUserClient(accessToken), 'create_post_with_recipe', recipeParams(input));
}

function checkDatabaseError(error) {
  if (!error) return;
  console.error('[POSTS SERVICE ERROR - edit]', error.code);
  throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi xử lý bài viết');
}

async function readOwnedPost(client, userId, id) {
  const { data: post, error } = await client.from('bai_dang')
    .select('ma_tac_gia, loai_bai, trang_thai, cong_thuc(ma_mon)')
    .eq('ma_bai', id)
    .maybeSingle();
  checkDatabaseError(error);
  if (!post || post.trang_thai === 'DRAFT' || post.trang_thai === 'DELETED') throw postNotFound();
  if (post.trang_thai === 'HIDDEN') {
    throw post.ma_tac_gia === userId ? notEditable() : postNotFound();
  }
  if (post.ma_tac_gia !== userId) throw notOwner();
  return post;
}

// Kiểm tra lại điều kiện ngay trong UPDATE để không ghi đè thao tác ở tab khác.
async function updatePublicRow(client, userId, id, type, changes, columns) {
  const { data, error } = await client.from('bai_dang')
    .update(changes)
    .eq('ma_bai', id)
    .eq('ma_tac_gia', userId)
    .eq('loai_bai', type)
    .eq('trang_thai', 'PUBLIC')
    .select(columns)
    .maybeSingle();
  checkDatabaseError(error);
  if (!data) {
    await readOwnedPost(client, userId, id);
    throw postNotFound();
  }
  return data;
}

async function updateReview(client, userId, id, input) {
  const { data: restaurant, error } = await client.from('quan_an')
    .select('ma_quan').eq('ma_quan', input.restaurant_id).eq('trang_thai', 'ACTIVE').maybeSingle();
  checkDatabaseError(error);
  if (!restaurant) throw invalidField('restaurant_id', 'Quán không tồn tại hoặc không hoạt động');
  if (input.dish_id !== undefined) {
    const { data: dish, error: dishError } = await client.from('mon_an')
      .select('ma_mon').eq('ma_mon', input.dish_id).eq('trang_thai', 'ACTIVE').maybeSingle();
    checkDatabaseError(dishError);
    if (!dish) throw invalidField('dish_id', 'Món ăn không tồn tại hoặc không hoạt động');
  }

  return updatePublicRow(client, userId, id, 'REVIEW', {
    tieu_de: input.title,
    noi_dung: input.content,
    ma_quan: input.restaurant_id,
    ma_mon_da_dung: input.dish_id ?? null,
    diem_danh_gia: input.rating,
    gia_da_tra: input.price_paid ?? null
  }, `
    id:ma_bai, type:loai_bai, title:tieu_de, content:noi_dung, rating:diem_danh_gia,
    price_paid:gia_da_tra, created_at:tao_luc, edited_at:sua_luc,
    restaurant:quan_an(id:ma_quan,name:ten_quan), dish:mon_an(id:ma_mon,name:ten_mon),
    author:nguoi_dung(id:ma_nd,display_name:ten_hien_thi)
  `);
}

export async function updatePost({ userId, accessToken }, id, body) {
  const client = createUserClient(accessToken);
  await getCurrentProfile(client, userId);
  const post = await readOwnedPost(client, userId, id);
  const input = parsePostUpdate(body, post.loai_bai);
  if (post.loai_bai === 'REVIEW') return updateReview(client, userId, id, input);

  if (!hasPrimaryIngredient(input.ingredients)) throw primaryIngredientRequiredError();
  if (input.dish_id !== post.cong_thuc?.ma_mon) throw dishChanged();
  return saveRecipe(client, 'update_post_with_recipe', { p_post_id: id, ...recipeParams(input) });
}

export async function deletePost({ userId, accessToken }, id) {
  const client = createUserClient(accessToken);
  await getCurrentProfile(client, userId);
  const post = await readOwnedPost(client, userId, id);
  await updatePublicRow(client, userId, id, post.loai_bai, { trang_thai: 'DELETED' }, 'ma_bai');
}

// Tạo bài đánh giá quán (docs/api.md mục 10.6). Người đăng lấy từ token; RPC kiểm tra quán
// và món còn ACTIVE, rating 1–5, rồi ghi bài REVIEW PUBLIC trong một câu lệnh.
export async function createReview({ accessToken, input }) {
  const { data, error } = await createUserClient(accessToken).rpc('create_review_post', {
    p_restaurant_id: input.restaurant_id,
    p_rating: input.rating,
    p_title: input.title,
    p_content: input.content,
    p_dish_id: input.dish_id ?? null,
    p_price_paid: input.price_paid ?? null
  });

  if (error) {
    const key = Object.keys(RPC_ERRORS).find(k => error.message?.includes(k));
    if (key) throw RPC_ERRORS[key]();
    console.error('[POSTS SERVICE ERROR - createReview]', error.code);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi lưu bài đánh giá');
  }

  return data;
}

// Ánh xạ lỗi của các RPC tương tác.
const INTERACTION_RPC_ERRORS = {
  ERR_UNAUTHORIZED: () =>
    new AppError(
      401,
      'UNAUTHORIZED',
      'Bạn cần đăng nhập để thực hiện thao tác này'
    ),

  ERR_FORBIDDEN: () =>
    new AppError(
      403,
      'FORBIDDEN',
      'Tài khoản không có quyền tương tác'
    ),

  ERR_POST_NOT_FOUND: () =>
    new AppError(
      404,
      'NOT_FOUND',
      'Không tìm thấy bài viết'
    ),

  ERR_INVALID_PARENT: () =>
    new AppError(
      400,
      'VALIDATION_ERROR',
      'Bình luận cha không hợp lệ',
      [
        {
          field: 'parent_id',
          message: 'Bình luận cha phải công khai và thuộc cùng bài viết'
        }
      ]
    ),

  ERR_VALIDATION: () =>
    new AppError(
      400,
      'VALIDATION_ERROR',
      'Dữ liệu không hợp lệ'
    )
};

// Hàm dùng chung cho các RPC tương tác.
async function callInteractionRpc(
  accessToken,
  functionName,
  params
) {
  const client = createUserClient(accessToken);

  const { data, error } = await client.rpc(
    functionName,
    params
  );

  if (error) {
    const key = Object.keys(
      INTERACTION_RPC_ERRORS
    ).find(k => error.message?.includes(k));

    if (key) {
      throw INTERACTION_RPC_ERRORS[key]();
    }

    console.error(
      '[POST INTERACTION ERROR]',
      functionName,
      error
    );

    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Đã xảy ra lỗi hệ thống khi tương tác bài viết'
    );
  }

  if (data == null) {
    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Không nhận được kết quả tương tác'
    );
  }

  return data;
}

// Thích hoặc bỏ thích bài viết.
export async function setPostReaction({
  accessToken,
  postId,
  value
}) {
  return callInteractionRpc(
    accessToken,
    'set_post_reaction',
    {
      p_post_id: postId,
      p_liked: value === 'like'
    }
  );
}

// Tạo bình luận gốc hoặc trả lời bình luận.
export async function createPostComment({
  accessToken,
  postId,
  content,
  parentId = null
}) {
  return callInteractionRpc(
    accessToken,
    'create_post_comment',
    {
      p_post_id: postId,
      p_content: content,
      p_parent_id: parentId
    }
  );
}

// Ghi nhận chia sẻ và tạo liên kết.
export async function sharePost({
  accessToken,
  postId
}) {
  const frontendUrl =
    process.env.FRONTEND_URL ||
    'http://localhost:5173';

  const shareUrl = new URL(
    `/posts/${postId}`,
    frontendUrl
  ).href;

  const result = await callInteractionRpc(
    accessToken,
    'share_public_post',
    {
      p_post_id: postId
    }
  );

  return {
    ...result,
    share_url: shareUrl
  };
}
