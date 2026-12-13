import { Router, type RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import type { AuthConfig } from './auth.config.js';
import { createAuthController } from './auth.controller.js';
import { loginSchemas, registerSchemas } from './auth.schemas.js';

interface AuthRouterOptions {
  config: AuthConfig;
  requireAuth: RequestHandler;
  rateLimiter: RequestHandler;
}

export function createAuthRouter({ config, requireAuth, rateLimiter }: AuthRouterOptions): Router {
  const controller = createAuthController(config);
  const router = Router();

  router.post('/register', rateLimiter, validate(registerSchemas), controller.register);
  router.post('/login', rateLimiter, validate(loginSchemas), controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', requireAuth, controller.me);

  return router;
}
