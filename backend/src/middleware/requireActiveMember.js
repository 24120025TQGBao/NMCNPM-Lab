import { createUserClient } from '../lib/supabase.js';
import { getCurrentProfile } from '../services/me.service.js';

// Dùng sau requireAuth để kiểm tra trạng thái hồ sơ theo JWT của người gọi.
export async function requireActiveMember(req, _res, next) {
  const { accessToken, userId } = req.auth;
  await getCurrentProfile(createUserClient(accessToken), userId, 'trang_thai');
  next();
}
