
import { z } from 'zod';
import { paginationQuerySchema } from '../utils/pagination.js';


const dishIdQuery = z.string()
  .regex(/^[1-9]\d{0,14}$/, 'Mã món phải là số nguyên dương')
  .transform(Number);

function numberQuery(label, min, max) {
  return z.string()
    .regex(
      /^-?(?:\d+(?:\.\d+)?|\.\d+)$/,
      `${label} phải là số hợp lệ`
    )
    .transform(Number)
    .pipe(
      z.number()
        .finite(`${label} phải là số hữu hạn`)
        .min(min, `${label} phải lớn hơn hoặc bằng ${min}`)
        .max(max, `${label} phải nhỏ hơn hoặc bằng ${max}`)
    );
}

const priceQuery = z.string()
  .regex(
    /^\d+(?:\.\d{1,2})?$/,
    'Giá phải là số không âm, tối đa 2 chữ số thập phân'
  )
  .transform(Number)
  .pipe(
    z.number()
      .finite()
      .min(0)
      .lt(1e10, 'Giá phải nhỏ hơn 10 tỷ đồng')
  );

export const restaurantsReadQuerySchema =
  paginationQuerySchema.extend({
    dish_id: dishIdQuery.optional(),

    q: z.string({
      invalid_type_error: 'Từ khóa tìm kiếm phải là chuỗi'
    })
      .trim()
      .min(2, 'Từ khóa tìm kiếm phải có ít nhất 2 ký tự')
      .optional(),

    lat: numberQuery('Vĩ độ', -90, 90).optional(),
    lng: numberQuery('Kinh độ', -180, 180).optional(),

    radius_m: numberQuery(
      'Bán kính',
      Number.MIN_VALUE,
      Number.MAX_VALUE
    ).optional(),

    price_min: priceQuery.optional(),
    price_max: priceQuery.optional()
  }).superRefine((query, ctx) => {

    if (
      (query.lat === undefined) !==
      (query.lng === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lat'],
        message: 'Phải cung cấp đồng thời lat và lng'
      });
    }


    if (
      query.radius_m !== undefined &&
      (query.lat === undefined || query.lng === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['radius_m'],
        message: 'Lọc bán kính yêu cầu lat và lng'
      });
    }


    if (
      query.price_min !== undefined &&
      query.price_max !== undefined &&
      query.price_min > query.price_max
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['price_min'],
        message: 'Giá tối thiểu không được lớn hơn giá tối đa'
      });
    }
  });
