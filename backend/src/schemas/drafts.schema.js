import { z } from 'zod';
import { cleanText } from '../utils/text.js';
import { createPostSchema, missingFieldErrorMap } from './posts.schema.js';

export const draftIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d{0,14}$/, { message: 'Định danh bản nháp (id) phải là số nguyên dương' })
    .transform(Number)
});

// Nháp được phép thiếu trường và để trống chữ. Chỉ kiểm tra kiểu và giới hạn kích thước
// của trường có gửi; đủ trường và độ dài tối thiểu chỉ bắt buộc khi đăng (createPostSchema).
function draftText(label, max) {
  return z
    .string({ invalid_type_error: `${label} phải là chuỗi ký tự` })
    .transform(cleanText)
    .pipe(z.string().max(max, { message: `${label} không được vượt quá ${max} ký tự` }))
    .nullable()
    .optional();
}

function draftId(label) {
  return z
    .number({ invalid_type_error: `${label} phải là số nguyên dương` })
    .int({ message: `${label} phải là số nguyên dương` })
    .positive({ message: `${label} phải là số nguyên dương` })
    .safe()
    .nullable()
    .optional();
}

const draftIngredientSchema = z.object({
  ingredient_id: draftId('Mã nguyên liệu'),
  name: draftText('Tên nguyên liệu', 100),
  quantity: z.number({ invalid_type_error: 'Định lượng phải là một số' }).nullable().optional(),
  unit: draftText('Đơn vị', 30),
  role: z.enum(['PRIMARY', 'SECONDARY'], { message: 'Vai trò phải là PRIMARY hoặc SECONDARY' }).optional()
});

const draftStepSchema = z.object({ content: draftText('Nội dung bước nấu', 1000) });

const recipeType = z.literal('RECIPE', {
  errorMap: () => ({ message: 'Bản nháp chỉ hỗ trợ bài công thức (RECIPE)' })
});

export const draftDataSchema = z.object({
  type: recipeType.optional(),
  dish_id: draftId('Mã món ăn (dish_id)'),
  title: draftText('Tiêu đề bài viết', 150),
  content: draftText('Nội dung bài viết', 2000),
  ingredients: z.array(draftIngredientSchema, { invalid_type_error: 'Nguyên liệu phải là một mảng' })
    .max(50, { message: 'Bài viết không được có quá 50 nguyên liệu' }).nullable().optional(),
  steps: z.array(draftStepSchema, { invalid_type_error: 'Các bước phải là một mảng' })
    .max(50, { message: 'Bài viết không được có quá 50 bước thực hiện' }).nullable().optional()
}, { required_error: 'Thiếu trường bắt buộc', invalid_type_error: 'data phải là một object' });

const draftBodySchema = z.object({
  type: recipeType.optional(),
  data: draftDataSchema
}, { required_error: 'Cần gửi nội dung bản nháp', invalid_type_error: 'Nội dung yêu cầu không hợp lệ' });

// Trả về phần data đã làm sạch. `type` chỉ dùng để kiểm tra, không lưu vào du_lieu.
export function parseDraftBody(body) {
  const { data } = draftBodySchema.parse(body);
  const stored = { ...data };
  delete stored.type;
  return stored;
}

// Đăng nháp phải qua đúng schema của POST /api/posts.
export function parseDraftForPublish(data) {
  return createPostSchema.parse(data, { errorMap: missingFieldErrorMap });
}
