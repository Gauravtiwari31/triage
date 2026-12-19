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
import { createIncidentsRouter } from './modules/incidents/incidents.routes.js';
import { isServiceInUse } from './modules/incidents/incidents.service.js';
import { createServicesRouter } from './modules/services/services.routes.js';
import { statusRouter } from './modules/status/status.routes.js';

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
  router.use('/public', statusRouter);
  router.use(
    '/auth',
    createAuthRouter({ config: auth, requireAuth, rateLimiter: authRateLimiter }),
  );
  // The catalog gets "is this service in use?" from the incidents module here, so the services
  // module never imports incident code (incidents depend on services, never the reverse).
  router.use('/services', createServicesRouter({ requireAuth, isServiceInUse }));
  router.use('/incidents', createIncidentsRouter({ requireAuth }));
  return router;
}
