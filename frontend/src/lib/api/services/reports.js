import { post } from '../client'

export const reports = {
  // POST /api/reports body { target_type: 'POST' | 'COMMENT', target_id, reason } (contract 8.3, BE16 đã triển khai).
  // Báo cáo trùng: 409 REPORT_ALREADY_EXISTS; đích không còn: 404.
  async create({ targetType, targetId, reason }, { signal } = {}) {
    await post('/reports', { target_type: targetType, target_id: targetId, reason }, { auth: true, signal, mockable: true })
  },
}
