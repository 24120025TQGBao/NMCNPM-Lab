import { z } from 'zod';

// Mã món ăn là số nguyên dương (bigint trong DB)
export const savedDishIdParamSchema = z.object({
  dishId: z
    .string()
    .regex(/^[1-9]\d{0,14}$/, { message: 'Mã món ăn (dishId) phải là số nguyên dương' })
    .transform(Number)
});
