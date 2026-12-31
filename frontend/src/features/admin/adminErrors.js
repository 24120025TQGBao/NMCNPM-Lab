import { vi } from '../../i18n/vi'

const t = vi.admin.errors

// Đổi ApiError của các thao tác quản trị thành thông báo tiếng Việt.
// op: 'resolve' (xử lý báo cáo) | 'lock' (khóa hoặc mở khóa tài khoản).
// Trả { kind, reason?, general? }. kind: 'unauthorized' | 'forbidden' | 'gone' | 'field' | 'general'.
// Theo contract 8.3: 500 khi khóa/mở khóa nghĩa là bước đồng bộ Supabase Auth lỗi; gửi lại cùng yêu cầu để hoàn tất.
export function describeAdminError(err, op) {
  const status = err?.status
  if (status === 401) return { kind: 'unauthorized', general: vi.errors.unauthorized }
  if (status === 403) return { kind: 'forbidden', general: t.forbidden }
  if (status === 409 && err?.code === 'REPORT_ALREADY_PROCESSED') return { kind: 'processed', general: t.reportGone }
  if (status === 404) {
    return op === 'resolve'
      ? { kind: 'gone', general: t.reportGone }
      : { kind: 'general', general: t.accountNotFound }
  }
  if (status === 400) {
    if (err.fields?.reason) return { kind: 'field', reason: err.fields.reason }
    return { kind: 'general', general: op === 'lock' ? t.lockRejected : err.message || vi.errors.validation }
  }
  if (status >= 500) return { kind: 'general', general: op === 'lock' ? t.lockSync : t.server }
  return { kind: 'general', general: err?.message || vi.errors.generic }
}
