import { Router } from 'express';

import {
  createDishesMatchController
} from '../controllers/dishes-match.controller.js';

import {
  optionalAuth
} from '../middleware/auth.js';

export function createDishesMatchRouter(client) {
  const router = Router();

  const controller =
    createDishesMatchController(client);

  router.get(
    '/',
    optionalAuth,
    controller.matchDishes
  );

  return router;
}