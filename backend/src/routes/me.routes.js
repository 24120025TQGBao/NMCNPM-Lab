import { Router } from 'express';
import { createMeController } from '../controllers/me.controller.js';
import { listMyRestaurants } from '../controllers/restaurants.controller.js';
import { getServiceRoleClient } from '../lib/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { paginationQuerySchema } from '../utils/pagination.js';
import { listDrafts } from '../services/drafts.service.js';
import { requireActiveMember } from '../middleware/requireActiveMember.js';
import { replaceAllergiesSchema, updateProfileSchema } from '../schemas/profile.schema.js';
import { getOwnAllergies, getOwnProfile, replaceOwnAllergies, updateOwnProfile } from '../services/profile.service.js';

const serviceRoleProfileClient = {
  from(table) {
    return getServiceRoleClient().from(table);
  }
};

export function createMeRouter(profileClient = serviceRoleProfileClient) {
  const router = Router();

  router.get('/', requireAuth, createMeController(profileClient));
  router.get('/restaurants', requireAuth, requireActiveMember, listMyRestaurants);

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

  router.get('/drafts', requireAuth, async (req, res) => {
    const query = paginationQuerySchema.parse(req.query);
    res.set('Cache-Control', 'private, no-store');
    res.json(await listDrafts(req.auth, query));
  });

  return router;
}
