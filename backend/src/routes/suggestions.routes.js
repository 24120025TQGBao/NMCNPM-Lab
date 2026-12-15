import { Router } from 'express';

import {
  createSuggestionsController
} from '../controllers/suggestions.controller.js';

import {
  optionalAuth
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

  return router;
}

export const suggestionsRouter =
  createSuggestionsRouter();