import { Router } from 'express';

import {
  createSuggestionsController
} from '../controllers/suggestions.controller.js';

import {
  optionalAuth,
  requireAuth
} from '../middleware/auth.js';

export function createSuggestionsRouter(
  client,
  options
) {
  const router = Router();

  const controller =
    createSuggestionsController(client, options);

  router.get(
    '/',
    optionalAuth,
    controller.getSuggestions
  );

  router.get(
    '/explore',
    requireAuth,
    controller.exploreSuggestions
  );

  return router;
}

export const suggestionsRouter =
  createSuggestionsRouter();