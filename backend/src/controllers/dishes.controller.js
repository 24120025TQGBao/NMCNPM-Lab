import { createDishesService } from '../services/dishes.service.js';
import { validateAllergyGroups } from '../services/allergy.service.js';
import { getAllergyClient, parseAllergyGroupIds } from '../utils/allergy.js';
import { AppError } from '../utils/AppError.js';

const FLAVORS = new Set(['MAN', 'CAY', 'NGOT', 'CHUA', 'THANH']);
const TAGS = new Set(['TROI_MUA', 'LUOI_NAU', 'CUOI_THANG', 'NAU_CHO_4', 'AN_NHE']);

function positiveInteger(raw, fallback, max = Number.MAX_SAFE_INTEGER) {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) return null;

  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= max
    ? parsed
    : null;
}

function csv(raw, field, max, valid, details) {
  if (raw === undefined || raw === '') return [];

  if (typeof raw !== 'string' || /\s/.test(raw)) {
    details.push({
      field,
      message: `${field} phải là danh sách cách nhau bằng dấu phẩy, không có khoảng trắng`
    });
    return [];
  }

  const parts = raw.split(',');

  if (parts.length > max || parts.some(value => !valid(value))) {
    details.push({
      field,
      message: `${field} chứa giá trị không hợp lệ hoặc vượt quá ${max} phần tử`
    });
    return [];
  }

  return [...new Set(parts)];
}

function invalid(res, details) {
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu không hợp lệ',
      details
    }
  });
}

function serverError(res, error) {
  console.error('[BE09 dishes] database error:', error);

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Lỗi máy chủ'
    }
  });
}

function idFromParams(req, res) {
  const id = positiveInteger(req.params.id, null);

  if (id === null) {
    invalid(res, [{ field: 'id', message: 'id phải là số nguyên dương' }]);
  }

  return id;
}

export function createDishesController(client) {
  const service = createDishesService(client);

  async function list(req, res, searchParameter) {
    const details = [];
    const rawSearch = req.query[searchParameter];
    let search = null;

    if (rawSearch !== undefined) {
      if (
        typeof rawSearch !== 'string' ||
        rawSearch.trim().length > 100
      ) {
        details.push({
          field: searchParameter,
          message: 'Từ khóa tìm kiếm phải là chuỗi tối đa 100 ký tự'
        });
      } else {
        search = rawSearch.trim() || null;
      }
    }

    const page = positiveInteger(req.query.page, 1);
    if (page === null) {
      details.push({
        field: 'page',
        message: 'page phải là số nguyên dương'
      });
    }

    const limit = positiveInteger(req.query.limit, 20, 50);
    if (limit === null) {
      details.push({
        field: 'limit',
        message: 'limit phải từ 1 đến 50'
      });
    }

    const tags = csv(req.query.the, 'the', 5, value => TAGS.has(value), details);

    const ingredients = csv(
      req.query.ingredients,
      'ingredients',
      20,
      value => positiveInteger(value, null) !== null && value[0] !== '0',
      details
    ).map(Number);

    const rawFlavor = req.query.flavor;
    const category = req.query.category ?? null;
    if (category !== null &&
        (typeof category !== 'string' || !/^[A-Z0-9_]{1,100}$/.test(category))) {
      details.push({ field: 'category', message: 'category phải là mã loại món hợp lệ' });
    }
    let flavor = null;

    if (rawFlavor !== undefined) {
      if (typeof rawFlavor !== 'string' || !FLAVORS.has(rawFlavor)) {
        details.push({
          field: 'flavor',
          message: 'flavor phải là MAN, CAY, NGOT, CHUA hoặc THANH'
        });
      } else {
        flavor = rawFlavor;
      }
    }

    let maxCookTime = null;

    if (req.query.max_cook_time !== undefined) {
      maxCookTime = positiveInteger(req.query.max_cook_time, null, 1440);

      if (maxCookTime === null) {
        details.push({
          field: 'max_cook_time',
          message: 'max_cook_time phải từ 1 đến 1440 phút'
        });
      }
    }

    let allergyGroupIds = [];

    try {
      allergyGroupIds = parseAllergyGroupIds(req.query.allergy_group_ids);
    } catch (error) {
      details.push({
        field: 'allergy_group_ids',
        message: error.message
      });
    }

    if (details.length) {
      return invalid(res, details);
    }

    try {
      const filterAllergies = Boolean(req.auth) || allergyGroupIds.length > 0;
      let allergyClient = null;

      if (filterAllergies) {
        allergyClient = await getAllergyClient(req);
        await validateAllergyGroups(allergyClient, allergyGroupIds);
      }

      const result = await service.getDishes({
        search,
        page,
        limit,
        tags,
        category,
        flavor,
        maxCookTime,
        ingredients,
        allergyGroupIds,
        allergyClient,
        filterAllergies
      });

      res.set('Cache-Control', 'private, no-store');
      return res.status(200).json({
        data: result.data,
        meta: { page, limit, total: result.total }
      });
    } catch (error) {
      if (error instanceof AppError) {
        return res.status(error.statusCode).json({
          error: {
            code: error.code,
            message: error.message,
            ...(error.details ? { details: error.details } : {})
          }
        });
      }

      if (error?.code === '22023') {
        return invalid(res, [{
          field: 'ingredients',
          message: 'Danh sách nguyên liệu chứa ID không tồn tại hoặc không hợp lệ'
        }]);
      }

      return serverError(res, error);
    }
  }

  return {
    async getCategories(req, res) {
      try {
        return res.status(200).json({ data: await service.getCategories() });
      } catch (error) {
        return serverError(res, error);
      }
    },
    // GET /api/dishes
    getDishes(req, res) {
      return list(req, res, 'search');
    },

    // GET /api/dishes/search
    searchByName(req, res) {
      return list(req, res, 'q');
    },

    // GET /api/dishes/:id
    async getDishById(req, res) {
      const id = idFromParams(req, res);
      if (id === null) return;

      try {
        const data = await service.getDishById(id);

        if (!data) {
          return res.status(404).json({
            error: {
              code: 'NOT_FOUND',
              message: 'Không tìm thấy món ăn'
            }
          });
        }

        return res.status(200).json({ data });
      } catch (error) {
        return serverError(res, error);
      }
    },

    // GET /api/dishes/:id/recipes
    async getDishRecipesById(req, res) {
      const id = idFromParams(req, res);
      if (id === null) return;

      const details = [];
      const page = positiveInteger(req.query.page, 1);
      const limit = positiveInteger(req.query.limit, 20, 50);

      if (page === null) {
        details.push({
          field: 'page',
          message: 'page phải là số nguyên dương'
        });
      }

      if (limit === null) {
        details.push({
          field: 'limit',
          message: 'limit phải từ 1 đến 50'
        });
      }

      if (details.length) {
        return invalid(res, details);
      }

      try {
        const dish = await service.getDishById(id);

        if (!dish) {
          return res.status(404).json({
            error: {
              code: 'NOT_FOUND',
              message: 'Không tìm thấy món ăn'
            }
          });
        }

        if (!Array.isArray(dish.recipes)) {
          throw new Error('Invalid recipes data');
        }

        const recipes = dish.recipes;
        const total = recipes.length;
        const start = (page - 1) * limit;

        return res.status(200).json({
          data: recipes.slice(start, start + limit),
          meta: { page, limit, total }
        });
      } catch (error) {
        return serverError(res, error);
      }
    },

    // GET /api/recipes/:id
    async getRecipeById(req, res) {
      const id = idFromParams(req, res);
      if (id === null) return;

      try {
        const data = await service.getRecipeById(id);

        if (!data) {
          return res.status(404).json({
            error: {
              code: 'NOT_FOUND',
              message: 'Không tìm thấy công thức'
            }
          });
        }

        return res.status(200).json({ data });
      } catch (error) {
        return serverError(res, error);
      }
    }
  };
}
