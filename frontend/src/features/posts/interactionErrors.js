import { vi } from '../../i18n/vi'

// Đổi ApiError của thao tác tương tác (thích, bình luận, báo cáo, chia sẻ) thành thông báo.
// kind: 'unauthorized' (nơi gọi chuyển sang /login) | 'field' | 'general'.
export function describeInteractionError(err, { fieldNames = [] } = {}) {
  const status = err?.status
  if (status === 401) return { kind: 'unauthorized', message: vi.errors.unauthorized }
  if (status === 403) return { kind: 'general', message: vi.post.interactions.errors.forbidden }
  if (status === 404) return { kind: 'general', message: vi.post.interactions.errors.notFound }
  if (status === 400) {
    for (const name of fieldNames) if (err.fields?.[name]) return { kind: 'field', field: name, message: err.fields[name] }
    return { kind: 'general', message: err.message || vi.errors.validation }
  }
  return { kind: 'general', message: err?.message || vi.errors.generic }
}
