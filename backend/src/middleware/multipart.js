import { AppError } from '../utils/AppError.js';

export function parseSingleFileUpload({
  fieldName = 'file',
  maxBytes,
  tooLargeMessage = 'Tệp vượt quá dung lượng cho phép'
}) {
  return async function multipartMiddleware(req, _res, next) {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
      return next(
        new AppError(400, 'VALIDATION_ERROR', 'Yêu cầu tải tệp phải dùng multipart/form-data', [
          { field: fieldName, message: 'Thiếu dữ liệu tệp tải lên' }
        ])
      );
    }

    try {
      const chunks = [];
      let totalBytes = 0;

      for await (const chunk of req) {
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          throw new AppError(413, 'FILE_TOO_LARGE', tooLargeMessage, [
            { field: fieldName, message: tooLargeMessage }
          ]);
        }
        chunks.push(chunk);
      }

      const rawBody = Buffer.concat(chunks);
      const formData = await new Response(rawBody, {
        headers: { 'content-type': contentType }
      }).formData();

      const entry = formData.get(fieldName);
      if (!entry || typeof entry === 'string' || typeof entry.arrayBuffer !== 'function') {
        throw new AppError(400, 'VALIDATION_ERROR', 'Vui lòng chọn tệp cần tải lên', [
          { field: fieldName, message: 'Thiếu tệp tải lên' }
        ]);
      }

      const buffer = Buffer.from(await entry.arrayBuffer());
      req.uploadedFile = {
        filename: entry.name || '',
        mimeType: entry.type || '',
        buffer
      };

      return next();
    } catch (err) {
      if (err instanceof AppError) return next(err);
      return next(
        new AppError(400, 'VALIDATION_ERROR', 'Không thể đọc dữ liệu tệp tải lên', [
          { field: fieldName, message: 'Dữ liệu multipart/form-data không hợp lệ' }
        ])
      );
    }
  };
}
