import { post } from '../client'
import { mapAttachment, unwrap } from '../mappers'

export const uploads = {
  // POST /api/uploads/avatar (cần đăng nhập). Trả về { bucket, path, url, type, mimeType, size }.
  async uploadAvatar(file, { signal } = {}) {
    const formData = new FormData()
    formData.append('file', file)
    const raw = unwrap(await post('/uploads/avatar', formData, { auth: true, signal }))
    return {
      bucket: raw?.bucket ?? 'avatars',
      path: raw?.path ?? '',
      url: raw?.url ?? null,
      type: raw?.type ?? 'IMAGE',
      mimeType: raw?.mime_type ?? null,
      size: typeof raw?.size === 'number' ? raw.size : null,
    }
  },

  // POST /api/uploads/media (cần đăng nhập). Dùng chung cho bài đăng công thức (US14) và bài đánh giá (US15).
  async uploadPostMedia(file, { signal } = {}) {
    const formData = new FormData()
    formData.append('file', file)
    const raw = unwrap(await post('/uploads/media', formData, { auth: true, signal }))
    return {
      ...mapAttachment(raw),
      bucket: raw?.bucket ?? 'post-media',
      mimeType: raw?.mime_type ?? null,
      size: typeof raw?.size === 'number' ? raw.size : null,
    }
  },
}
