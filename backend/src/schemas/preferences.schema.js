import { z } from 'zod';

const invalidId = 'Mã thuộc tính phải là số nguyên dương trong phạm vi an toàn';
const positiveId = z
  .number({
    required_error: invalidId,
    invalid_type_error: invalidId
  })
  .int(invalidId)
  .positive(invalidId)
  .safe(invalidId);

export const replacePreferencesSchema = z
  .object({
    attribute_ids: z
      .array(positiveId, {
        required_error: 'attribute_ids phải là một mảng mã thuộc tính',
        invalid_type_error: 'attribute_ids phải là một mảng mã thuộc tính'
      })
      .superRefine((ids, ctx) => {
        if (new Set(ids).size !== ids.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Danh sách sở thích không được chứa mã trùng lặp'
          });
        }
      }),
    user_id: z.unknown().optional()
  })
  .strict('Có trường ngoài cấu trúc sở thích ăn uống');
