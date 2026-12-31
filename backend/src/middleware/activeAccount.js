import { createUserClient } from '../lib/supabase.js';
import { getCurrentProfile } from '../services/me.service.js';

// Read the current database state on every protected request: an existing JWT
// remains valid after an account is locked. Identity always comes from requireAuth.
export function createActiveAccountMiddleware(profileClient) {
  return async function requireActiveAccount(req, _res, next) {
    try {
      const client = profileClient ?? createUserClient(req.auth.accessToken);
      req.auth.profile = await getCurrentProfile(client, req.auth.userId);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
