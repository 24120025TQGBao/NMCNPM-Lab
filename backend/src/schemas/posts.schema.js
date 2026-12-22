import { z } from 'zod';
import { textField } from '../utils/text.js';
import { paginationQuerySchema } from '../utils/pagination.js';
import { priceField } from './restaurants.schema.js';

// type mặc định RECIPE để giữ hành vi cũ; type=ALL không làm trong Sprint 4 (docs/api.md mục 10.6).
const TYPE_MESSAGE = 'Loại bài (type) phải là RECIPE hoặc REVIEW';
export const postTypeSchema = z.enum(['RECIPE', 'REVIEW'], { message: TYPE_MESSAGE }).default('RECIPE');

// Bọc trong object để lỗi báo đúng trường type.
export const postTypeBodySchema = z.object({ type: postTypeSchema });

export const listPostsQuerySchema = paginationQuerySchema.extend({
  type: postTypeSchema
});

export const listCommentsQuerySchema = paginationQuerySchema;

// Kiểm tra ID bài viết.
export const postIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d{0,14}$/, {
      message: 'Định danh bài viết (id) phải là số nguyên dương'
    })
    .transform(Number)
});

function positiveInt(label) {
  return z
    .number({
      invalid_type_error: `${label} phải là số nguyên dương`
    })
    .int({
      message: `${label} phải là số nguyên dương`
    })
    .positive({
      message: `${label} phải là số nguyên dương`
    });
}

// Schema nguyên liệu của bài viết.
export const postIngredientSchema = z
  .object({
    ingredient_id: positiveInt('Mã nguyên liệu')
      .optional()
      .nullable(),

    name: textField('Tên nguyên liệu', {
      max: 100
    })
      .optional()
      .nullable(),

    quantity: z
      .number({
        invalid_type_error: 'Định lượng phải là một số'
      })
      .positive({
        message: 'Định lượng phải là số lớn hơn 0'
      })
      .optional()
      .nullable(),

    unit: textField('Đơn vị', {
      max: 30
    })
      .optional()
      .nullable(),

    role: z
      .enum(['PRIMARY', 'SECONDARY'], {
        message: 'Vai trò phải là PRIMARY hoặc SECONDARY'
      })
      .optional()
  })
  .refine(
    data => Boolean(data.ingredient_id || data.name),
    {
      message:
        'Nguyên liệu phải có ít nhất một trong hai: ingredient_id hoặc name',
      path: ['name']
    }
  );

// Schema bước thực hiện.
export const postStepSchema = z.object({
  content: textField('Nội dung bước nấu', {
    max: 1000
  })
});

// Schema tạo bài viết.
export const createPostSchema = z
  .object({
    dish_id: positiveInt('Mã món ăn (dish_id)'),

    title: textField('Tiêu đề bài viết', {
      min: 3,
      max: 150
    }),

    content: textField('Nội dung bài viết', {
      max: 2000
    })
      .optional()
      .nullable(),

    ingredients: z
      .array(postIngredientSchema)
      .min(1, {
        message: 'Bài viết phải có ít nhất 1 nguyên liệu'
      })
      .max(50, {
        message: 'Bài viết không được có quá 50 nguyên liệu'
      }),

    steps: z
      .array(postStepSchema)
      .min(1, {
        message: 'Bài viết phải có ít nhất 1 bước thực hiện'
      })
      .max(50, {
        message: 'Bài viết không được có quá 50 bước thực hiện'
      })
  })
  .superRefine((data, ctx) => {
    const seen = new Set();

    data.ingredients.forEach((ing, index) => {
      const key = ing.ingredient_id
        ? `id:${ing.ingredient_id}`
        : ing.name
          ? `name:${ing.name.toLowerCase()}`
          : null;

      if (!key) return;

      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ingredients', index],
          message: 'Nguyên liệu bị trùng trong cùng công thức'
        });
      }

      seen.add(key);
    });
  });

const reviewBodySchema = z.object({
  restaurant_id: positiveInt('Mã quán').safe(),
  dish_id: positiveInt('Mã món ăn').safe().optional(),
  rating: z.number({
    required_error: 'Cần chấm sao cho quán',
    invalid_type_error: 'Số sao phải là số nguyên từ 1 đến 5'
  }).refine(value => Number.isInteger(value) && value >= 1 && value <= 5,
    'Số sao phải là số nguyên từ 1 đến 5'),
  title: textField('Tiêu đề bài viết', { min: 3, max: 150 }),
  content: textField('Nội dung bài viết', { max: 2000 }),
  price_paid: z.number({ invalid_type_error: 'Giá đã trả phải là số' })
    .refine(value => value >= 0 && value < 1e10 && Number(value.toFixed(2)) === value,
      'Giá đã trả phải từ 0 đến dưới 10 tỷ đồng, tối đa 2 chữ số thập phân')
    .nullish(),
  ingredients: z.never({ invalid_type_error: 'Bài đánh giá không có nguyên liệu' }).optional(),
  steps: z.never({ invalid_type_error: 'Bài đánh giá không có bước nấu' }).optional()
});

// Thông báo tiếng Việt khi thiếu trường bắt buộc.
export function missingFieldErrorMap(issue, context) {
  if (issue.code === 'invalid_type' && issue.received === 'undefined') {
    return { message: 'Thiếu trường bắt buộc' };
  }
  return { message: context.defaultError };
}

// Chọn schema theo loại đang lưu, kể cả khi client không gửi type.
export function parsePostUpdate(body, currentType) {
  z.object({
    type: z.literal(currentType, { errorMap: () => ({ message: 'Không được đổi loại bài viết' }) }).optional()
  }, { required_error: 'Cần gửi nội dung bài viết', invalid_type_error: 'Nội dung yêu cầu không hợp lệ' }).parse(body);
  const schema = currentType === 'REVIEW' ? reviewBodySchema : createPostSchema;
  return schema.parse(body, { errorMap: missingFieldErrorMap });
}

// Schema tạo bài đánh giá quán (type = REVIEW). Mọi user_id, author_id trong body bị bỏ qua.
export const createReviewSchema = z.object({
  restaurant_id: positiveInt('Mã quán (restaurant_id)'),

  rating: z
    .number({
      required_error: 'Cần chấm số sao từ 1 đến 5',
      invalid_type_error: 'Số sao (rating) phải là số nguyên từ 1 đến 5'
    })
    .int({ message: 'Số sao (rating) phải là số nguyên từ 1 đến 5' })
    .min(1, { message: 'Số sao (rating) phải từ 1 đến 5' })
    .max(5, { message: 'Số sao (rating) phải từ 1 đến 5' }),

  title: textField('Tiêu đề bài đánh giá', {
    min: 3,
    max: 150,
    requiredMessage: 'Cần nhập tiêu đề bài đánh giá'
  }),

  content: textField('Nội dung bài đánh giá', {
    max: 2000,
    requiredMessage: 'Cần nhập nội dung bài đánh giá'
  }),

  dish_id: positiveInt('Mã món ăn (dish_id)').nullish(),

  price_paid: priceField.nullish(),

  // Bài đánh giá không có công thức: gửi kèm là lỗi, không âm thầm bỏ qua.
  ingredients: z.undefined({ invalid_type_error: 'Bài đánh giá không được kèm nguyên liệu (ingredients)' }),
  steps: z.undefined({ invalid_type_error: 'Bài đánh giá không được kèm bước thực hiện (steps)' })
}, {
  required_error: 'Cần nhập nội dung bài đánh giá',
  invalid_type_error: 'Nội dung bài đánh giá phải là một đối tượng'
});

// Schema thêm hoặc bỏ Like.
export const setReactionSchema = z.object({
  value: z.literal('like').nullable()
});

// Schema tạo bình luận hoặc trả lời bình luận.
export const createCommentSchema = z.object({
  content: textField('Nội dung bình luận', {
    max: 2000
  }),

  parent_id: positiveInt('Mã bình luận cha')
    .safe()
    .nullable()
    .optional()
});
