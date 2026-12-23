import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

function formatPath(path) {
  return path.reduce((acc, part) => {
    if (typeof part === 'number') return `${acc}[${part}]`;
    return acc ? `${acc}.${part}` : String(part);
  }, '');
}

export function errorHandler(err, _req, res, _next) {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Dung lượng yêu cầu vượt quá 100 KB' }
    });
  }

  // Lỗi JSON body không đúng cú pháp từ express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu JSON trong request body không hợp lệ'
      }
    });
  }

  // Lỗi validation từ Zod
  if (err instanceof ZodError) {
    const details = err.issues.map(issue => ({
      field: formatPath(issue.path),
      message: issue.message
    }));

    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu không hợp lệ',
        details
      }
    });
  }

  // Lỗi nghiệp vụ định nghĩa qua AppError
  if (err instanceof AppError) {
    const response = {
      error: {
        code: err.code,
        message: err.message
      }
    };
    if (err.details) {
      response.error.details = err.details;
    }
    if (err.extra) {
      Object.assign(response.error, err.extra);
    }
    return res.status(err.statusCode).json(response);
  }

  // Lỗi nội bộ không lường trước
  console.error('[UNHANDLED ERROR]', err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Đã xảy ra lỗi hệ thống'
    }
  });
}

