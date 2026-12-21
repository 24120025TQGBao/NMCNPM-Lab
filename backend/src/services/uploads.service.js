import { createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import {
  AVATAR_BUCKET,
  POST_MEDIA_BUCKET,
  buildUserStoragePath,
  validateUploadedFile
} from '../utils/mediaValidation.js';

const SIGNED_URL_TTL_SECONDS = 3600;

function mapStorageError(error) {
  const status = Number(error?.statusCode || error?.status || 0);
  const message = String(error?.message || '');

  if (status === 413 || /maximum allowed size|payload too large|file size/i.test(message)) {
    return new AppError(413, 'FILE_TOO_LARGE', 'Tệp vượt quá dung lượng cho phép');
  }
  if (status === 409 || /already exists|duplicate/i.test(message)) {
    return new AppError(409, 'CONFLICT', 'Tệp đã tồn tại và không thể ghi đè');
  }
  if (status === 403 || /row-level security|not allowed|forbidden|unauthorized/i.test(message)) {
    return new AppError(403, 'FORBIDDEN', 'Tài khoản không có quyền tải tệp lên');
  }
  if (status === 400 || status === 415 || /mime type|invalid key/i.test(message)) {
    return new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Định dạng tệp không được hỗ trợ');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi tải tệp lên');
}

export async function uploadAvatar({ accessToken, userId, file }) {
  const validated = validateUploadedFile(file, { allowVideo: false });
  const storagePath = buildUserStoragePath(userId, validated.ext);
  const client = createUserClient(accessToken);

  const { error: uploadError } = await client.storage
    .from(AVATAR_BUCKET)
    .upload(storagePath, file.buffer, {
      contentType: validated.mime,
      upsert: false
    });

  if (uploadError) {
    console.error('[UPLOADS SERVICE ERROR - uploadAvatar]', uploadError);
    throw mapStorageError(uploadError);
  }

  const { data: publicData } = client.storage.from(AVATAR_BUCKET).getPublicUrl(storagePath);

  return {
    bucket: AVATAR_BUCKET,
    path: storagePath,
    url: publicData?.publicUrl ?? null,
    type: validated.type,
    mime_type: validated.mime,
    size: validated.size
  };
}

export async function uploadPostMedia({ accessToken, userId, file }) {
  const validated = validateUploadedFile(file, { allowVideo: true });
  const storagePath = buildUserStoragePath(userId, validated.ext);
  const client = createUserClient(accessToken);

  const { error: uploadError } = await client.storage
    .from(POST_MEDIA_BUCKET)
    .upload(storagePath, file.buffer, {
      contentType: validated.mime,
      upsert: false
    });

  if (uploadError) {
    console.error('[UPLOADS SERVICE ERROR - uploadPostMedia]', uploadError);
    throw mapStorageError(uploadError);
  }

  let previewUrl = null;
  if (typeof client.storage.from(POST_MEDIA_BUCKET).createSignedUrl === 'function') {
    const { data: signedData } = await client.storage
      .from(POST_MEDIA_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
    previewUrl = signedData?.signedUrl ?? null;
  }

  return {
    bucket: POST_MEDIA_BUCKET,
    path: storagePath,
    url: previewUrl,
    type: validated.type,
    mime_type: validated.mime,
    size: validated.size
  };
}

export async function signAttachmentList(client, attachments) {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return attachments;
  }

  const bucket = client?.storage?.from?.(POST_MEDIA_BUCKET);
  if (!bucket || typeof bucket.createSignedUrls !== 'function') {
    return attachments;
  }

  const paths = [...new Set(attachments.map(item => item?.path).filter(Boolean))];
  if (paths.length === 0) {
    return attachments;
  }

  const { data, error } = await bucket.createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  if (error || !Array.isArray(data)) {
    console.error('[UPLOADS SERVICE ERROR - signAttachmentList]', error);
    return attachments;
  }

  const urlByPath = new Map(
    data
      .filter(row => row?.path && row?.signedUrl)
      .map(row => [row.path, row.signedUrl])
  );

  return attachments.map(item => ({
    ...item,
    url: urlByPath.get(item.path) ?? item.url ?? null
  }));
}

export async function signPostsAttachments(client, posts) {
  if (!Array.isArray(posts) || posts.length === 0) {
    return posts;
  }

  const allAttachments = posts.flatMap(post =>
    Array.isArray(post?.attachments) ? post.attachments : []
  );

  if (allAttachments.length === 0) {
    return posts;
  }

  const bucket = client?.storage?.from?.(POST_MEDIA_BUCKET);
  if (!bucket || typeof bucket.createSignedUrls !== 'function') {
    return posts;
  }

  const paths = [...new Set(allAttachments.map(item => item?.path).filter(Boolean))];
  if (paths.length === 0) {
    return posts;
  }

  const { data, error } = await bucket.createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  if (error || !Array.isArray(data)) {
    console.error('[UPLOADS SERVICE ERROR - signPostsAttachments]', error);
    return posts;
  }

  const urlByPath = new Map(
    data
      .filter(row => row?.path && row?.signedUrl)
      .map(row => [row.path, row.signedUrl])
  );

  return posts.map(post => {
    if (!Array.isArray(post?.attachments) || post.attachments.length === 0) {
      return post;
    }
    return {
      ...post,
      attachments: post.attachments.map(item => ({
        ...item,
        url: urlByPath.get(item.path) ?? item.url ?? null
      }))
    };
  });
}
