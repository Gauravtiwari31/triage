import { createApp, type AppOptions } from '../src/app.js';
import { createLogger } from '../src/lib/logger.js';

/** The real app with logging silenced. Tests never call listen(). */
export function createTestApp(options: Partial<AppOptions> = {}) {
  return createApp({ logger: createLogger('silent'), ...options });
}
