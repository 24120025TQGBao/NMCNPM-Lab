import { z } from 'zod';
import { paginationQuerySchema } from '../utils/pagination.js';

const idMessage = 'Mã phải là số nguyên dương trong phạm vi an toàn';
const positiveId = z.number({
  required_error: idMessage,
  invalid_type_error: idMessage
}).int(idMessage).positive(idMessage).safe(idMessage);

const reason = z.string({
  required_error: 'Cần nhập lý do',
  invalid_type_error: 'Lý do phải là chuỗi ký tự'
}).trim().min(1, 'Lý do không được để trống')
  .refine(value => !value.includes('\u0000'), 'Lý do chứa ký tự không hợp lệ');

export const createReportSchema = z.object({
  target_type: z.enum(['POST', 'COMMENT'], { message: 'Loại nội dung phải là POST hoặc COMMENT' }),
  target_id: positiveId,
  reason
});

export const reportIdSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, idMessage).transform(Number).pipe(positiveId)
});

export const reportResolutionSchema = z.object({
  decision: z.enum(['RESOLVED', 'DISMISSED'], { message: 'Kết quả phải là RESOLVED hoặc DISMISSED' }),
  reason
});

export const accountIdSchema = z.object({
  id: z.string().uuid('Mã tài khoản phải là UUID')
});

export const accountStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'LOCKED'], { message: 'Trạng thái phải là ACTIVE hoặc LOCKED' }),
  reason
});

export const listReportsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['PENDING', 'RESOLVED', 'DISMISSED'], {
    message: 'Trạng thái phải là PENDING, RESOLVED hoặc DISMISSED'
  }).optional()
});