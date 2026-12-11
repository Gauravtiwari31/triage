import { Router } from 'express';
import { createRequireAuth } from './middleware/auth.js';
import {
  createAuthRateLimiter,
  noRateLimit,
  type RateLimitOptions,
} from './middleware/rate-limit.js';
import type { AuthConfig } from './modules/auth/auth.config.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';

export interface ApiRouterOptions {
  auth: AuthConfig;
  /** Limit for login/register per IP, or false to turn it off (tests). */
  authRateLimit: RateLimitOptions | false;
}

/** Everything under /api/v1. */
export function createApiRouter({ auth, authRateLimit }: ApiRouterOptions): Router {
  const requireAuth = createRequireAuth(auth);
  const authRateLimiter = authRateLimit ? createAuthRateLimiter(authRateLimit) : noRateLimit;

  const router = Router();
  router.use('/health', healthRouter);
  router.use(
    '/auth',
    createAuthRouter({ config: auth, requireAuth, rateLimiter: authRateLimiter }),
  );
  return router;
}
