import { getAnonClient, createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { primaryIngredientRequiredError } from '../utils/primaryIngredient.js';
import { signAttachmentList, signPostsAttachments } from './uploads.service.js';

// Danh sách bài viết công khai.
export async function listPosts({
  page = 1,
  limit = 20
}) {
  const anonClient = getAnonClient();
  const { data, error } = await anonClient.rpc(
    'get_public_posts',
    {
      p_page: page,
      p_limit: limit
    }
  );

  if (error || !data) {
    console.error('[POSTS SERVICE ERROR - listPosts]', error);

    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Đã xảy ra lỗi hệ thống khi tải danh sách bài viết'
    );
  }

  const signedData = await signPostsAttachments(anonClient, data.data ?? []);

  return {
    data: signedData,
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

  const { data, error } = await client.rpc(
    'get_public_post',
    {
      p_id: id
    }
  );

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

  if (Array.isArray(data.attachments) && data.attachments.length > 0) {
    return {
      ...data,
      attachments: await signAttachmentList(client, data.attachments)
    };
  }

  return data;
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

// Ánh xạ mã lỗi do hàm RPC create_post_with_recipe ném ra sang lỗi theo contract
const RPC_ERRORS = {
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
  ERR_INGREDIENT_NOT_FOUND: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ingredients', message: 'Có nguyên liệu (ingredient_id) không tồn tại' }
    ]),
  ERR_INGREDIENT_DUPLICATE: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ingredients', message: 'Nguyên liệu bị trùng trong cùng công thức' }
    ]),
  ERR_INVALID_ATTACHMENT: () =>
    new AppError(400, 'VALIDATION_ERROR', 'Tệp đính kèm không hợp lệ', [
      { field: 'attachments', message: 'Tệp đính kèm không hợp lệ hoặc không thuộc quyền sở hữu của bạn' }
    ])
};

export async function createPost({ accessToken, input }) {
  const userClient = createUserClient(accessToken);

  const rpcParams = {
    p_dish_id: input.dish_id,
    p_title: input.title,
    p_content: input.content ?? null,
    p_ingredients: input.ingredients,
    p_steps: input.steps
  };

  if (Array.isArray(input.attachments) && input.attachments.length > 0) {
    rpcParams.p_attachments = input.attachments;
  }

  // Toàn bộ việc lưu bài, công thức, nguyên liệu, bước, tệp đính kèm chạy trong MỘT transaction của Postgres
  const { data, error } = await userClient.rpc('create_post_with_recipe', rpcParams);

  if (error) {
    const key = Object.keys(RPC_ERRORS).find(k => error.message?.includes(k));
    if (key) throw RPC_ERRORS[key]();
    console.error('[POSTS SERVICE ERROR - createPost]', error.code);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi lưu bài viết');
  }

  if (Array.isArray(data?.attachments) && data.attachments.length > 0) {
    return {
      ...data,
      attachments: await signAttachmentList(userClient, data.attachments)
    };
  }

  return data;
}

export async function attachPostMedia({ accessToken, postId, attachments }) {
  const userClient = createUserClient(accessToken);

  const { data, error } = await userClient.rpc('attach_post_media', {
    p_post_id: postId,
    p_attachments: attachments
  });

  if (error) {
    if (error.message?.includes('ERR_UNAUTHORIZED')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập để thực hiện thao tác này');
    }
    if (error.message?.includes('ERR_FORBIDDEN')) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền gắn tệp vào bài viết này');
    }
    if (error.message?.includes('ERR_POST_NOT_FOUND')) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài viết');
    }
    if (error.message?.includes('ERR_INVALID_ATTACHMENT')) {
      throw RPC_ERRORS.ERR_INVALID_ATTACHMENT();
    }
    console.error('[POSTS SERVICE ERROR - attachPostMedia]', error);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi lưu tệp đính kèm');
  }

  return signAttachmentList(userClient, data ?? []);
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
