import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type Express, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { errorHandler } from './middleware/error-handler.js';
import { apiNotFound } from './middleware/not-found.js';
import { requestId } from './middleware/request-id.js';
import { createApiRouter, type ApiRouterOptions } from './routes.js';

export interface AppOptions extends ApiRouterOptions {
  logger: Logger;
  /** Set in production: Render's proxy sits in front, so trust one hop for req.ip and req.secure. */
  trustProxy?: boolean;
  /** Absolute path to the built client. When set, Express serves the SPA as well as the API. */
  clientDist?: string;
}

const HEALTH_PATH = '/api/v1/health';

/** Builds the Express app without listening, so tests can drive it with Supertest. */
export function createApp({
  logger,
  auth,
  authRateLimit,
  trustProxy = false,
  clientDist,
}: AppOptions): Express {
  const app = express();

  // The order of these middleware is deliberate: headers and the request ID come first, so every
  // response and log line has them, and the error handler comes last, so it catches everything.
  if (trustProxy) {
    app.set('trust proxy', 1);
  }
  app.use(helmet());
  app.use(requestId);
  app.use(
    pinoHttp<Request, Response>({
      logger,
      genReqId: (_req, res) => res.locals.requestId,
      // Platform health checks hit this every few seconds; don't flood the logs with them.
      autoLogging: { ignore: (req) => req.originalUrl === HEALTH_PATH },
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api/v1', createApiRouter({ auth, authRateLimit }));
  app.use('/api', apiNotFound);

  if (clientDist) {
    serveClient(app, clientDist);
  }

  app.use(errorHandler);
  return app;
}

function serveClient(app: Express, clientDist: string): void {
  const indexHtml = path.join(clientDist, 'index.html');

  // Vite content-hashes every file under /assets, so they can be cached for a year.
  // fallthrough: false makes a missing asset a 404 instead of falling through to index.html.
  app.use(
    '/assets',
    express.static(path.join(clientDist, 'assets'), {
      immutable: true,
      maxAge: '1y',
      fallthrough: false,
    }),
  );
  app.use(express.static(clientDist, { index: false }));

  // SPA fallback. Express 5 requires a named wildcard: a bare '*' crashes at boot.
  // index.html is never cached, so a new deploy is picked up on the next load.
  app.get('/{*splat}', (_req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(indexHtml);
  });
}
