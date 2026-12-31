import { Router } from 'express';
import { createMeController } from '../controllers/me.controller.js';
import { getServiceRoleClient } from '../lib/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { replaceAllergiesSchema, updateProfileSchema } from '../schemas/profile.schema.js';
import { replacePreferencesSchema } from '../schemas/preferences.schema.js';
import { getOwnAllergies, getOwnProfile, replaceOwnAllergies, updateOwnProfile } from '../services/profile.service.js';
import { getOwnPreferences, replaceOwnPreferences } from '../services/preferences.service.js';

const serviceRoleProfileClient = {
  from(table) {
    return getServiceRoleClient().from(table);
  }
};

export function createMeRouter(profileClient = serviceRoleProfileClient) {
  const router = Router();

  router.get('/', requireAuth, createMeController(profileClient));

  router.get('/profile', requireAuth, async (req, res) => {
    res.json({ data: await getOwnProfile(req.auth) });
  });

  router.put('/profile', requireAuth, async (req, res) => {
    const input = updateProfileSchema.parse(req.body);
    res.json({ data: await updateOwnProfile(req.auth, input) });
  });

  router.get('/allergies', requireAuth, async (req, res) => {
    res.json({ data: await getOwnAllergies(req.auth) });
  });

  router.put('/allergies', requireAuth, async (req, res) => {
    const input = replaceAllergiesSchema.parse(req.body);
    res.json({ data: await replaceOwnAllergies(req.auth, input) });
  });

  router.get('/preferences', requireAuth, async (req, res) => {
    res.json({ data: await getOwnPreferences(req.auth) });
  });

  router.put('/preferences', requireAuth, async (req, res) => {
    const input = replacePreferencesSchema.parse(req.body);
    res.json({ data: await replaceOwnPreferences(req.auth, input) });
  });

  return router;
}
