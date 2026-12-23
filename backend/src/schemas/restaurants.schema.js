import { z } from 'zod';
import { paginationQuerySchema } from '../utils/pagination.js';
import { textField } from '../utils/text.js';

function idParam(label) {
  return z.string()
    .regex(/^[1-9]\d{0,14}$/, `${label} phải là số nguyên dương`)
    .transform(Number);
}

export const restaurantIdParamSchema = z.object({ id: idParam('Mã quán') });
export const dishIdParamSchema = z.object({ dishId: idParam('Mã món ăn') });
export const menuParamsSchema = restaurantIdParamSchema.merge(dishIdParamSchema);

function coordinate(label, max) {
  const message = `${label} phải là số từ ${-max} đến ${max}`;
  return z.number({ required_error: message, invalid_type_error: message })
    .min(-max, message).max(max, message);
}

export const restaurantBodySchema = z.object({
  name: textField('Tên quán', { min: 2, max: 150, requiredMessage: 'Cần nhập tên quán' }),
  address: textField('Địa chỉ', { min: 5, max: 300, requiredMessage: 'Cần nhập địa chỉ' }),
  location: z.object({
    lat: coordinate('Vĩ độ', 90),
    lng: coordinate('Kinh độ', 180)
  }, {
    required_error: 'Cần nhập vị trí quán',
    invalid_type_error: 'Vị trí quán phải gồm vĩ độ và kinh độ'
  }),
  opening_hours: textField('Giờ mở cửa', { max: 100 }).nullish(),
  description: textField('Mô tả', { max: 1000 }).nullish(),
  confirm_not_duplicate: z.boolean({
    invalid_type_error: 'Xác nhận không trùng quán phải là true hoặc false'
  }).default(false)
}, { required_error: 'Cần nhập thông tin quán', invalid_type_error: 'Thông tin quán phải là một đối tượng' });

// Quy tắc giá dùng chung cho MenuItem.price và bài đánh giá price_paid (docs/api.md mục 10.0).
export const priceField = z.number({ required_error: 'Cần nhập giá bán', invalid_type_error: 'Giá bán phải là số' })
  .finite('Giá bán phải là số hữu hạn')
  .min(0, 'Giá bán không được âm')
  .lt(1e10, 'Giá bán phải nhỏ hơn 10 tỷ đồng')
  .refine(value => Number(value.toFixed(2)) === value, 'Giá bán có tối đa 2 chữ số thập phân');

export const menuPriceBodySchema = z.object({
  price: priceField
}, { required_error: 'Cần nhập giá bán', invalid_type_error: 'Thông tin giá bán phải là một đối tượng' });

export const myRestaurantsQuerySchema = paginationQuerySchema;
export const reviewsQuerySchema = paginationQuerySchema;
