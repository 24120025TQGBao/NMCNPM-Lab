import crypto from 'node:crypto';
import path from 'node:path';
import { AppError } from './AppError.js';

export const AVATAR_BUCKET = 'avatars';
export const POST_MEDIA_BUCKET = 'post-media';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_POST_ATTACHMENTS = 10;

export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
export const ALLOWED_MEDIA_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.mp4']);

export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const ALLOWED_MEDIA_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'video/mp4']);

const EXT_TO_CANONICAL_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4'
};

export function detectMediaSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg', type: 'IMAGE' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png', type: 'IMAGE' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp', type: 'IMAGE' };
  }

  // MP4 (ISO Base Media File Format): ....ftyp
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { ext: '.mp4', mime: 'video/mp4', type: 'VIDEO' };
  }

  return null;
}

export function validateUploadedFile(file, { allowVideo = false } = {}) {
  const allowedExts = allowVideo ? ALLOWED_MEDIA_EXTENSIONS : ALLOWED_IMAGE_EXTENSIONS;
  const allowedMimes = allowVideo ? ALLOWED_MEDIA_MIMES : ALLOWED_IMAGE_MIMES;
  const formatHint = allowVideo
    ? 'Chỉ hỗ trợ định dạng .jpg, .png, .webp hoặc .mp4'
    : 'Chỉ hỗ trợ ảnh định dạng .jpg, .png hoặc .webp';

  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Tệp tải lên không được để trống', [
      { field: 'file', message: 'Vui lòng chọn tệp hợp lệ' }
    ]);
  }

  const ext = path.extname(String(file.filename || '')).toLowerCase();
  const normalizedMime = String(file.mimeType || '').split(';')[0].trim().toLowerCase();

  if (!ext || !allowedExts.has(ext)) {
    throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', formatHint, [
      { field: 'file', message: formatHint }
    ]);
  }

  if (normalizedMime && !allowedMimes.has(normalizedMime)) {
    throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', formatHint, [
      { field: 'file', message: formatHint }
    ]);
  }

  const expectedMime = EXT_TO_CANONICAL_MIME[ext];
  if (normalizedMime && normalizedMime !== expectedMime) {
    throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Định dạng MIME không khớp với đuôi tệp', [
      { field: 'file', message: formatHint }
    ]);
  }

  const detected = detectMediaSignature(file.buffer);
  if (!detected || !allowedMimes.has(detected.mime) || detected.mime !== expectedMime) {
    throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', `Nội dung tệp không hợp lệ. ${formatHint}`, [
      { field: 'file', message: formatHint }
    ]);
  }

  const maxBytes = detected.type === 'VIDEO' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.buffer.length > maxBytes) {
    const label = detected.type === 'VIDEO' ? 'Video vượt quá dung lượng tối đa 25 MB' : 'Ảnh vượt quá dung lượng tối đa 5 MB';
    throw new AppError(413, 'FILE_TOO_LARGE', label, [
      { field: 'file', message: label }
    ]);
  }

  return {
    ext: detected.ext,
    mime: detected.mime,
    type: detected.type,
    size: file.buffer.length
  };
}

export function buildUserStoragePath(userId, ext) {
  return `${userId}/${crypto.randomUUID()}${ext}`;
}
