import { Router } from 'express';
import * as controller from '../controllers/restaurants.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireActiveMember } from '../middleware/requireActiveMember.js';

export function createRestaurantsRouter(client) {
  const router = Router();
  const member = [requireAuth, requireActiveMember];

  // BE22 (Châu): thêm GET / và GET /:id từ restaurants-read.controller.js.
  router.get('/:id/reviews', controller.createReviewsHandler(client));

  router.post('/', member, controller.createRestaurant);
  router.put('/:id', member, controller.updateRestaurant);
  router.delete('/:id', member, controller.deleteRestaurant);
  router.put('/:id/menu/:dishId', member, controller.upsertMenuItem);
  router.delete('/:id/menu/:dishId', member, controller.deleteMenuItem);

  return router;
}
