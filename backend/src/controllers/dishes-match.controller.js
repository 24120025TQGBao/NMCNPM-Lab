import { createDishesMatchService } from '../services/dishes-match.service.js';
import {
  parseAllergyGroupIds,
  getAllergyClient
} from '../utils/allergy.js';

import {
  validateAllergyGroups
} from '../services/allergy.service.js';

import { AppError } from '../utils/AppError.js';

function parseIngredients(raw, details) {
  if (typeof raw !== 'string' || raw.length === 0) {
    details.push({ field: 'ingredients', message: 'Cần chọn ít nhất 1 nguyên liệu' });
    return [];
  }

  const parts = raw.split(',');
  if (parts.length > 300 || parts.some(id => !/^[1-9][0-9]*$/.test(id))) {
    details.push({ field: 'ingredients', message: 'ingredients phải là danh sách ID nguyên dương cách nhau bằng dấu phẩy' });
    return [];
  }
  const ids = [...new Set(parts.map(Number))];
  if (ids.some(id => !Number.isSafeInteger(id)) || ids.length < 1 || ids.length > 30) {
    details.push({ field: 'ingredients', message: 'ingredients phải có từ 1 đến 30 ID nguyên liệu hợp lệ' });
    return [];
  }
  return ids;
}

function parsePantry(raw, details) {
  if (raw === undefined) return true;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  details.push({ field: 'pantry', message: 'pantry chỉ nhận true hoặc false' });
  return null;
}

function validationError(res, details) {
  return res.status(400).json({
    error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details }
  });
}

export function createDishesMatchController(client) {
  return {
    async matchDishes(req, res) {
      const details = [];

      const ingredientIds = parseIngredients(
        req.query.ingredients,
        details
      );

      const includePantry = parsePantry(
        req.query.pantry,
        details
      );

      let allergyGroupIds = [];

      try {
        allergyGroupIds = parseAllergyGroupIds(
          req.query.allergy_group_ids
        );
      } catch (error) {
        details.push({
          field: 'allergy_group_ids',
          message: error.message
        });
      }

      if (details.length) {
        return validationError(res, details);
      }

      try {
        const requestClient =
          client ?? await getAllergyClient(req);

        await validateAllergyGroups(
          requestClient,
          allergyGroupIds
        );

        const service =
          createDishesMatchService(requestClient);

        const data = await service.matchDishes({
          ingredientIds,
          includePantry,
          allergyGroupIds
        });

        return res.status(200).json({ data });

      } catch (error) {
        if (error instanceof AppError) {
          return res.status(error.statusCode).json({
            error: {
              code: error.code,
              message: error.message,
              ...(error.details
                ? { details: error.details }
                : {})
            }
          });
        }

        if (error?.code === '22023') {
          return validationError(res, [
            {
              field: 'ingredients',
              message:
                'Danh sách nguyên liệu chứa ID không hợp lệ'
            }
          ]);
        }

        console.error(
          '[DISHES MATCH ERROR]',
          error
        );

        return res.status(500).json({
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Lỗi máy chủ'
          }
        });
      }
    }
  };
}