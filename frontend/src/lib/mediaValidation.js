export const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024 // 25 MB
export const MAX_POST_ATTACHMENTS = 10

export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp']
export const ALLOWED_MEDIA_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.mp4']

export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const ALLOWED_MEDIA_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'video/mp4'])

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
}

function getExtension(filename) {
  const name = String(filename ?? '').trim().toLowerCase()
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx) : ''
}

export function validateMediaFile(file, { allowVideo = false } = {}) {
  const allowedExts = allowVideo ? ALLOWED_MEDIA_EXTENSIONS : ALLOWED_IMAGE_EXTENSIONS
  const allowedMimes = allowVideo ? ALLOWED_MEDIA_MIMES : ALLOWED_IMAGE_MIMES
  const formatError = allowVideo
    ? 'Chỉ hỗ trợ tệp định dạng .jpg, .png, .webp hoặc .mp4.'
    : 'Chỉ hỗ trợ ảnh định dạng .jpg, .png hoặc .webp.'

  if (!file || typeof file !== 'object') {
    return { ok: false, error: 'Vui lòng chọn tệp hợp lệ.' }
  }

  const ext = getExtension(file.name)
  const mime = String(file.type ?? '').split(';')[0].trim().toLowerCase()

  if (!ext || !allowedExts.includes(ext)) {
    return { ok: false, error: formatError }
  }

  const expectedMime = EXT_TO_MIME[ext]
  if (mime && (!allowedMimes.has(mime) || mime !== expectedMime)) {
    return { ok: false, error: formatError }
  }

  if (typeof file.size !== 'number' || file.size <= 0) {
    return { ok: false, error: 'Tệp tải lên không được để trống.' }
  }

  const isVideo = expectedMime === 'video/mp4'
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: isVideo
        ? 'Video vượt quá dung lượng tối đa 25 MB.'
        : 'Ảnh vượt quá dung lượng tối đa 5 MB.',
    }
  }

  return { ok: true, type: isVideo ? 'VIDEO' : 'IMAGE', mime: expectedMime }
}
