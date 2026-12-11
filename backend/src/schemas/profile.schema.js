import { z } from 'zod';

function nonBlankText(label) {
  return z.string({
    required_error: `Cần nhập ${label}`,
    invalid_type_error: `${label} phải là chuỗi ký tự`
  }).trim().min(1, `${label} không được để trống`)
    .refine(value => !value.includes('\u0000'), `${label} chứa ký tự không hợp lệ`);
}

const invalidId = 'Mã phải là số nguyên dương trong phạm vi an toàn';
const positiveId = z.number({
  required_error: invalidId, invalid_type_error: invalidId
}).int(invalidId).positive(invalidId).safe(invalidId);

export const updateProfileSchema = z.object({
  display_name: nonBlankText('Tên hiển thị'),
  avatar_url: z.string().trim().url('Đường dẫn ảnh không hợp lệ')
    .regex(/^https?:\/\/[^\s/?#]+[^\s]*$/i, 'Đường dẫn ảnh phải dùng HTTP hoặc HTTPS').nullable(),
  dietary_notes: nonBlankText('Ghi chú ăn uống')
    .refine(value => [...value].length <= 2000, 'Ghi chú ăn uống tối đa 2000 ký tự').nullable(),
  user_id: z.unknown().optional()
}).strict('Có trường ngoài cấu trúc hồ sơ');

function uniqueIds(ids, ctx) {
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Danh sách không được chứa mã trùng lặp' });
  }
}

export const replaceAllergiesSchema = z.object({
  allergy_group_ids: z.array(positiveId).superRefine(uniqueIds),
  ingredient_restrictions: z.array(z.object({
    ingredient_id: positiveId,
    type: z.enum(['ALLERGY', 'AVOID'], { message: 'Loại hạn chế phải là ALLERGY hoặc AVOID' })
  }).strict('Có trường ngoài cấu trúc hạn chế nguyên liệu'))
    .superRefine((rows, ctx) => uniqueIds(rows.map(row => row.ingredient_id), ctx)),
  user_id: z.unknown().optional()
}).strict('Có trường ngoài cấu trúc dị ứng');
