import { AppError } from '../utils/AppError.js';
import { getAllMatches } from './dishes-match.service.js';
import { getUnknownAllergyIngredients, describeUnknownAllergyIngredients } from './allergy-ingredients.service.js';

export async function validateAllergyGroups(client, allergyGroupIds) {
  if (allergyGroupIds.length === 0) return;

  const { data, error } = await client.rpc('recipe_allergy_assessment', {
    p_recipe_id: null,
    p_group_ids: allergyGroupIds
  });

  if (error?.code === '22023') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Nhóm dị ứng không hợp lệ',
      [
        {
          field: 'allergy_group_ids',
          message: 'Nhóm dị ứng không tồn tại'
        }
      ]
    );
  }

  if (error) throw error;

  if (!Array.isArray(data) || data.length !== 1) {
    throw new Error('Invalid allergy assessment');
  }
}

export async function getEligibleDishes(client, allergyGroupIds) {
  const rows = await getAllMatches(client, [], false, allergyGroupIds);

  const eligible = new Map();

  for (const row of rows) {
    if (
      !Array.isArray(row.unknown_allergy_ingredients) ||
      typeof row.is_incomplete !== 'boolean'
    ) {
      throw new Error('Invalid allergy assessment');
    }

    const dishId = Number(row.ma_mon);

    const recipeId = row.ma_ct == null ? null : Number(row.ma_ct);
    const unknownIds = row.unknown_allergy_ingredients.map(Number);

    const ids = [
      dishId,
      ...unknownIds,
      ...(recipeId === null ? [] : [recipeId])
    ];

    if (ids.some(id => !Number.isSafeInteger(id) || id < 1)) {
      throw new Error('Invalid database ID');
    }

    eligible.set(dishId, {
      recipe_id: recipeId,
      is_incomplete: row.is_incomplete || recipeId === null,
      unknown_allergy_ingredient_ids: unknownIds
    });
  }

  const names = await getUnknownAllergyIngredients(client,
    [...eligible.values()].flatMap(item => item.unknown_allergy_ingredient_ids));
  for (const item of eligible.values()) {
    item.unknown_allergy_ingredients = describeUnknownAllergyIngredients(
      item.unknown_allergy_ingredient_ids, names);
  }
  return eligible;
}

export async function assessCatalogRecipe(client, recipeId, allergyGroupIds, { includeIngredientNames = true } = {}) {
  const { data, error } = await client.rpc('recipe_allergy_assessment', {
    p_recipe_id: recipeId,
    p_group_ids: allergyGroupIds
  });

  if (error) throw error;

  if (!Array.isArray(data) || data.length !== 1) {
    throw new Error('Invalid recipe allergy assessment');
  }

  const assessment = data[0];

  if (
    typeof assessment.excluded !== 'boolean' ||
    !Array.isArray(assessment.unknown_ingredient_ids)
  ) {
    throw new Error('Invalid allergy assessment fields');
  }

  const unknownIds = assessment.unknown_ingredient_ids.map(Number);

  if (unknownIds.some(id => !Number.isSafeInteger(id) || id < 1)) {
    throw new Error('Invalid allergy ingredient ID');
  }

  const ids = [...new Set(unknownIds)];
  const names = includeIngredientNames ? await getUnknownAllergyIngredients(client, ids) : null;
  return {
    excluded: assessment.excluded,
    unknown_allergy_ingredient_ids: ids,
    unknown_allergy_ingredients: names ? describeUnknownAllergyIngredients(ids, names) : []
  };
}
