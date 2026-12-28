export class AppError extends Error {
  // extra: trường bổ sung đặt ngay trong error, ví dụ candidates của RESTAURANT_DUPLICATE_SUSPECTED.
  constructor(statusCode, code, message, details = undefined, extra = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.extra = extra;
    Error.captureStackTrace(this, this.constructor);
  }
}

