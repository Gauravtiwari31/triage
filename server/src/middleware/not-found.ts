import type { RequestHandler } from 'express';
import { NotFoundError } from '../lib/errors.js';

/**
 * JSON 404 for any unmatched /api path. Mounted before the SPA fallback, otherwise unknown
 * API routes would get index.html with a 200.
 */
export const apiNotFound: RequestHandler = (req) => {
  throw new NotFoundError(`No API route matches ${req.method} ${req.baseUrl}${req.path}.`, {
    code: 'ROUTE_NOT_FOUND',
  });
};
