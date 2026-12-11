import { createApp, type AppOptions } from '../src/app.js';
import { createLogger } from '../src/lib/logger.js';
import type { AuthConfig } from '../src/modules/auth/auth.config.js';

export const TEST_AUTH: AuthConfig = {
  jwtSecret: 'test-only-secret-that-is-at-least-32-characters',
  sessionTtlSeconds: 60 * 60,
  bcryptRounds: 4,
  secureCookies: false,
};

/** The real app with logging silenced and no rate limit. Tests never call listen(). */
export function createTestApp(options: Partial<AppOptions> = {}) {
  return createApp({
    logger: createLogger('silent'),
    auth: TEST_AUTH,
    authRateLimit: false,
    ...options,
  });
}
