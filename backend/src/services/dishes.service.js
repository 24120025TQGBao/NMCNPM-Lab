import { assessCatalogRecipe } from './allergy.service.js';
import { getUnknownAllergyIngredients, describeUnknownAllergyIngredients } from './allergy-ingredients.service.js';

function listResult(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.data) ||
      !Number.isSafeInteger(Number(value.total)) || Number(value.total) < 0) {
    throw new Error('Unexpected catalog search result');
  }
  return { data: value.data, total: Number(value.total) };
}

function detailResult(value) {
  if (value !== null && (typeof value !== 'object' || Array.isArray(value))) {
    throw new Error('Unexpected catalog detail result');
  }
  return value;
}

export function createDishesService(client) {
  async function call(name, params) {
    const { data, error } = await client.rpc(name, params);
    if (error) throw error;
    return data;
  }

  async function searchPage({
    search = null,
    page = 1,
    limit = 20,
    tags = [],
    category = null,
    flavor = null,
    maxCookTime = null,
    ingredients = []
  }) {
    const filters = tags.length > 0 || category !== null || flavor !== null ||
      maxCookTime !== null || ingredients.length > 0;
    const name = filters ? 'search_catalog_dishes' : 'search_public_dishes';
    const params = filters
      ? {
          ...(category === null ? {} : { p_category: category }),
          p_search: search,
          p_tag_codes: tags,
          p_flavor: flavor,
          p_max_cook_time: maxCookTime,
          p_ingredient_ids: ingredients,
          p_page: page,
          p_limit: limit
        }
      : { p_search: search, p_page: page, p_limit: limit };

    return listResult(await call(name, params));
  }

  async function getAllSearchCandidates(params) {
    const pageSize = 50;
    const dishes = [];
    const seen = new Set();
    let currentPage = 1;
    let expectedTotal = null;

    while (true) {
      const result = await searchPage({ ...params, page: currentPage, limit: pageSize });

      if (expectedTotal === null) expectedTotal = result.total;
      if (result.total !== expectedTotal || result.data.length > pageSize) {
        throw new Error('Inconsistent catalog pagination');
      }

      for (const dish of result.data) {
        const dishId = Number(dish.id);
        if (!Number.isSafeInteger(dishId) || dishId < 1 || seen.has(dishId)) {
          throw new Error('Invalid catalog dish ID');
        }
        seen.add(dishId);
        dishes.push(dish);
      }

      if (dishes.length === expectedTotal) break;
      if (dishes.length > expectedTotal || result.data.length < pageSize) {
        throw new Error('Incomplete catalog pagination');
      }
      currentPage += 1;
    }

    return dishes;
  }

  async function recipeContainsIngredients(recipeId, ingredientIds) {
    if (ingredientIds.length === 0) return true;

    const recipe = detailResult(await call('get_catalog_recipe', { p_id: recipeId }));
    if (!recipe || !Array.isArray(recipe.ingredients)) {
      throw new Error('Invalid catalog recipe');
    }

    const availableIds = new Set(
      recipe.ingredients.map(ingredient => Number(ingredient.ingredient_id))
    );
    return ingredientIds.every(id => availableIds.has(id));
  }

  async function assessCatalogDish(dish, {
    allergyClient,
    allergyGroupIds,
    maxCookTime,
    ingredients
  }) {
    const detail = detailResult(await call('get_catalog_dish', { p_id: Number(dish.id) }));
    if (!detail || !Array.isArray(detail.recipes)) {
      throw new Error('Invalid catalog dish');
    }

    // Món chưa có công thức công khai.
    if (detail.recipes.length === 0) {
      if (maxCookTime !== null || ingredients.length > 0) return null;
      return {
        ...dish,
        recipe_id: null,
        is_incomplete: true,
        unknown_allergy_ingredient_ids: [],
        unknown_allergy_ingredients: []
      };
    }

    // Ưu tiên công thức đầy đủ, sau đó theo ID.
    const recipes = [...detail.recipes].sort((a, b) =>
      Number(a.incomplete) - Number(b.incomplete) || Number(a.id) - Number(b.id)
    );

    for (const recipe of recipes) {
      const recipeId = Number(recipe.id);
      if (!Number.isSafeInteger(recipeId) || recipeId < 1 ||
          typeof recipe.incomplete !== 'boolean') {
        throw new Error('Invalid recipe metadata');
      }

      if (maxCookTime !== null) {
        const minutes = recipe.prep_time_minutes;
        if (!Number.isInteger(minutes) || minutes > maxCookTime) continue;
      }

      if (!await recipeContainsIngredients(recipeId, ingredients)) continue;

      const assessment = await assessCatalogRecipe(
        allergyClient,
        recipeId,
        allergyGroupIds,
        { includeIngredientNames: false }
      );
      if (assessment.excluded) continue;

      return {
        ...dish,
        recipe_id: recipeId,
        is_incomplete: recipe.incomplete,
        unknown_allergy_ingredient_ids: assessment.unknown_allergy_ingredient_ids,
        unknown_allergy_ingredients: assessment.unknown_allergy_ingredients
      };
    }

    return null;
  }

  return {
    async getDishes({
      search = null,
      page = 1,
      limit = 20,
      tags = [],
      category = null,
      flavor = null,
      maxCookTime = null,
      ingredients = [],
      allergyGroupIds = [],
      allergyClient = null,
      filterAllergies = false
    }) {
      const params = {
        search, page, limit, tags, category, flavor, maxCookTime, ingredients
      };

      if (!filterAllergies) return searchPage(params);
      if (!allergyClient) throw new Error('Missing allergy client');

      // Lọc toàn bộ kết quả trước khi phân trang.
      const candidates = await getAllSearchCandidates(params);
      const results = new Array(candidates.length);
      let nextIndex = 0;
      let stopped = false;
      // Keep the existing ceiling of five active dish assessments, but avoid
      // holding every free slot until the slowest dish in a batch finishes.
      async function worker() {
        try {
          while (!stopped && nextIndex < candidates.length) {
            const index = nextIndex++;
            results[index] = await assessCatalogDish(candidates[index], {
              allergyClient, allergyGroupIds, maxCookTime, ingredients
            });
          }
        } catch (error) {
          stopped = true;
          throw error;
        }
      }
      await Promise.all(Array.from({ length: Math.min(5, candidates.length) }, worker));
      const eligible = results.filter(dish => dish !== null);

      const start = (page - 1) * limit;
      const pageItems = eligible.slice(start, start + limit);
      // Names are display data: fetch once for the returned page, after all
      // allergy exclusions and pagination. Missing names still fail closed.
      const names = await getUnknownAllergyIngredients(allergyClient,
        pageItems.flatMap(dish => dish.unknown_allergy_ingredient_ids));
      return {
        data: pageItems.map(dish => ({
          ...dish,
          unknown_allergy_ingredients: describeUnknownAllergyIngredients(dish.unknown_allergy_ingredient_ids, names)
        })),
        total: eligible.length
      };
    },

    async getCategories() {
      const { data, error } = await client
        .from('thuoc_tinh_mon')
        .select('nhom_tt, gia_tri');
      if (error) throw error;

      const normalize = value => value.trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toUpperCase()
        .replace(/ /g, '_');
      const categories = new Map();

      for (const row of data ?? []) {
        if (typeof row.nhom_tt !== 'string' || typeof row.gia_tri !== 'string') {
          continue;
        }
        if (!['LOAI_MON', 'LOAI', 'CATEGORY', 'TYPE'].includes(normalize(row.nhom_tt))) {
          continue;
        }

        const code = normalize(row.gia_tri);
        if (code && /^[A-Z0-9_]{1,100}$/.test(code)) {
          categories.set(code, { code, name: row.gia_tri.trim() });
        }
      }

      return [...categories.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    },

    async getDishById(id) {
      return detailResult(await call('get_catalog_dish', { p_id: id }));
    },

    async getRecipeById(id) {
      return detailResult(await call('get_catalog_recipe', { p_id: id }));
    }
  };
}
