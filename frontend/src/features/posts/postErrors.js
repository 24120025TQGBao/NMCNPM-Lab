import { vi } from '../../i18n/vi'

// Chuẩn hóa thông báo lỗi tiếng Việt cho thao tác sửa/xóa bài và bản nháp (BE24 / contract 10.8, 10.9).
export function describePostMutationError(err, fallback) {
  if (!err) return fallback
  if (err.status === 413 || err.code === 'PAYLOAD_TOO_LARGE') return vi.errors.payloadTooLarge
  if (err.code === 'NOT_POST_OWNER') return vi.editPost.errors.notOwner
  if (err.code === 'POST_NOT_EDITABLE') return vi.editPost.errors.notEditable
  if (err.code === 'PROFILE_NOT_FOUND') return vi.profile.missing
  if (err.status === 404) return vi.editPost.errors.notFound
  if (err.status === 403) return vi.errors.forbidden
  if (err.status === 0) return vi.errors.network
  return err.message || fallback
}

export function describeDraftError(err, fallback, { existingDraft = true } = {}) {
  if (!err) return fallback
  if (err.status === 413 || err.code === 'PAYLOAD_TOO_LARGE') return vi.errors.payloadTooLarge
  if (err.code === 'PROFILE_NOT_FOUND') return vi.profile.missing
  if (err.status === 404) return existingDraft ? vi.drafts.gone : vi.drafts.apiUnavailable
  if (err.status === 403) return vi.errors.forbidden
  if (err.status === 0) return vi.errors.network
  return err.message || fallback
}
