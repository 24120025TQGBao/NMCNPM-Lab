import { AppError } from './AppError.js';

export function hasPrimaryIngredient(ingredients) {
  return ingredients.some(ingredient => ingredient.role === 'PRIMARY');
}

export function primaryIngredientRequiredError() {
  return new AppError(400, 'VALIDATION_ERROR', 'Công thức phải có ít nhất một nguyên liệu chính', [
    { field: 'ingredients', message: 'Chọn ít nhất một nguyên liệu có role PRIMARY' }
  ]);
}
