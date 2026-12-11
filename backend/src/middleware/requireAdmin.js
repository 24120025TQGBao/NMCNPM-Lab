import { createUserClient } from '../lib/supabase.js';
import { getCurrentProfile } from '../services/me.service.js';
import { AppError } from '../utils/AppError.js';

// Mount after requireAuth so the profile lookup uses the verified caller's JWT.
export async function requireAdmin(req, _res, next) {
  const { userId, accessToken } = req.auth ?? {};
  if (!userId || !accessToken) {
    throw new AppError(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập để thực hiện thao tác này');
  }

  const profile = await getCurrentProfile(createUserClient(accessToken), userId);
  if (profile.vai_tro !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn cần quyền quản trị để thực hiện thao tác này');
  }

  next();
}
