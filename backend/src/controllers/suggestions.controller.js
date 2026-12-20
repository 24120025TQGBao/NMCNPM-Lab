import {
  suggestionsQuerySchema
} from '../schemas/suggestions.schema.js';

import {
  createSuggestionsService
} from '../services/suggestions.service.js';

import {
  getAllergyClient
} from '../utils/allergy.js';

import {
  validateAllergyGroups
} from '../services/allergy.service.js';

import {
  getServiceRoleClient
} from '../lib/supabase.js';

export function createSuggestionsController(
  client,
  options
) {
  return {
    async getSuggestions(req, res, next) {
      try {
        const params =
          suggestionsQuerySchema.parse(req.query);

        const shouldFilter =
          Boolean(req.auth) ||
          params.allergy_group_ids.length > 0;

        const requestClient = client ?? (
          shouldFilter
            ? await getAllergyClient(req)
            : getServiceRoleClient()
        );

        if (shouldFilter) {
          await validateAllergyGroups(
            requestClient,
            params.allergy_group_ids
          );
        }

        const service = createSuggestionsService(
          requestClient,
          options
        );

        const data = await service.getSuggestions({
          ...params,
          filterAllergies: shouldFilter
        });

        return res.status(200).json({ data });

      } catch (error) {
        return next(error);
      }
    },

    async exploreSuggestions(req, res, next) {
      try {
        const params =
          suggestionsQuerySchema.parse(req.query);

        const requestClient =
          client ?? await getAllergyClient(req);

        await validateAllergyGroups(
          requestClient,
          params.allergy_group_ids
        );

        const service = createSuggestionsService(
          requestClient,
          options
        );

        const data = await service.getSuggestions({
          ...params,
          filterAllergies: true,
          explore: true,
          userId: req.auth.userId
        });

        return res.status(200).json({ data });

      } catch (error) {
        return next(error);
      }
    }
  };
}