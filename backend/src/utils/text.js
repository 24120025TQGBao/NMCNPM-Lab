import { z } from 'zod';

// Làm sạch văn bản.
export function cleanText(value) {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
      ''
    )
    .trim();
}

export function textField(label, { min = 1, max, requiredMessage }) {
  return z
    .string({
      required_error: requiredMessage,
      invalid_type_error: `${label} phải là chuỗi ký tự`
    })
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(min, {
          message:
            min === 1
              ? `${label} không được để trống`
              : `${label} phải có ít nhất ${min} ký tự`
        })
        .max(max, {
          message: `${label} không được vượt quá ${max} ký tự`
        })
    );
}
