import { Router } from 'express';
import {
  listSavedDishesHandler,
  saveDishHandler,
  removeSavedDishHandler
} from '../controllers/savedDishes.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { createActiveAccountMiddleware } from '../middleware/activeAccount.js';

export function createSavedDishesRouter(profileClient) {
  const router = Router();
  const requireActiveAccount = createActiveAccountMiddleware(profileClient);

  router.get('/', requireAuth, requireActiveAccount, listSavedDishesHandler);
  router.put('/:dishId', requireAuth, requireActiveAccount, saveDishHandler);
  router.delete('/:dishId', requireAuth, requireActiveAccount, removeSavedDishHandler);

  return router;
}
