import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../lib/errors.js';

export interface RateLimitOptions {
  windowMs: number;
  limit: number;
}

/**
 * Per-IP limit for login and register, the brute-force surface. The count lives in memory,
 * so it is per instance and resets on restart (fine for one instance; see known limitations).
 */
export function createAuthRateLimiter({ windowMs, limit }: RateLimitOptions): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        new AppError(
          429,
          'RATE_LIMITED',
          'Too many attempts. Please wait a few minutes and try again.',
        ),
      );
    },
  });
}

export const noRateLimit: RequestHandler = (_req, _res, next) => {
  next();
};
