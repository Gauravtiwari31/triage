import path from 'node:path';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/mongoose.js';
import { durationToSeconds } from './lib/duration.js';
import { createLogger } from './lib/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;
const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
// Same relative path from src/ (tsx in dev) and dist/ (node in production).
const CLIENT_DIST = path.resolve(import.meta.dirname, '../../client/dist');

async function main(): Promise<void> {
  const env = loadEnv();
  const isProduction = env.NODE_ENV === 'production';
  const logger = createLogger(env.LOG_LEVEL, { pretty: env.NODE_ENV === 'development' });

  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled promise rejection');
    process.exit(1);
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    process.exit(1);
  });

  await connectDatabase(env.MONGODB_URI);
  logger.info('Connected to MongoDB');

  const app = createApp({
    logger,
    auth: {
      jwtSecret: env.JWT_SECRET,
      sessionTtlSeconds: durationToSeconds(env.JWT_TTL),
      bcryptRounds: env.BCRYPT_ROUNDS,
      secureCookies: isProduction,
    },
    authRateLimit: { windowMs: AUTH_RATE_LIMIT_WINDOW_MS, limit: env.AUTH_RATE_LIMIT_MAX },
    trustProxy: isProduction,
    ...(isProduction && { clientDist: CLIENT_DIST }),
  });

  const server = app.listen(env.PORT, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'HTTP server failed to start');
      process.exit(1);
    }
    logger.info(`Listening on http://localhost:${env.PORT}`);
  });

  // Render sends SIGTERM on every deploy: stop taking connections, let in-flight requests
  // finish, close MongoDB, then exit. A timer forces the exit if draining hangs.
  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');

    setTimeout(() => {
      logger.error('Shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    server.close(() => {
      disconnectDatabase().then(
        () => {
          logger.info('Shutdown complete');
          process.exit(0);
        },
        (error: unknown) => {
          logger.error({ err: error }, 'Failed to close MongoDB cleanly');
          process.exit(1);
        },
      );
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
