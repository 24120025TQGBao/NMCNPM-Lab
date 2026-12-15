import { env } from '../config/env.js';

export function requestLogger(req, res, next) {
  if (env.NODE_ENV === 'test') return next();

  const start = process.hrtime.bigint();
  const path = req.path;
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`[HTTP] ${req.method} ${path} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
}
