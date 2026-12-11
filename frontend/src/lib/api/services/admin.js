import { get, put } from '../client'
import { mapModerationResult, mapPage, mapReport, unwrap } from '../mappers'

// Contract 8.3 (đã triển khai, BE16). Backend tự kiểm tra quyền ADMIN: 401 chưa đăng nhập, 403 không đủ quyền.
export const admin = {
  // GET /api/admin/reports?status=&page=&limit=. status: 'PENDING' | 'RESOLVED' | 'DISMISSED'; bỏ trống = tất cả.
  async listReports({ status, page, limit, signal } = {}) {
    return mapPage(await get('/admin/reports', { query: { status, page, limit }, auth: true, signal, mockable: true }), mapReport)
  },
  // PUT /api/admin/reports/:id/resolution body { decision: 'RESOLVED' | 'DISMISSED', reason }.
  // RESOLVED ẩn nội dung bị báo cáo. 404: báo cáo không còn ở trạng thái chờ xử lý (hoặc đích không còn).
  async resolveReport(reportId, { decision, reason }, { signal } = {}) {
    return mapModerationResult(unwrap(await put(
      `/admin/reports/${encodeURIComponent(reportId)}/resolution`, { decision, reason },
      { auth: true, signal, mockable: true },
    )))
  },
  // PUT /api/admin/users/:id/status body { status: 'LOCKED' | 'ACTIVE', reason }. :id là UUID tài khoản.
  // 400: kể cả tự khóa chính mình. 500: bước đồng bộ Supabase Auth lỗi, gửi lại cùng yêu cầu để hoàn tất.
  async setUserStatus(userId, { status, reason }, { signal } = {}) {
    return mapModerationResult(unwrap(await put(
      `/admin/users/${encodeURIComponent(userId)}/status`, { status, reason },
      { auth: true, signal, mockable: true },
    )))
  },
}
