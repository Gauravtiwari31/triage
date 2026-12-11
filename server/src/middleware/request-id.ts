import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

// An upstream id is reused only if it is short and plain, so it can't inject anything into
// logs or response headers. Anything else gets a fresh UUID.
const SAFE_REQUEST_ID = /^[\w.-]{1,128}$/;

export const requestId: RequestHandler = (req, res, next) => {
  const inbound = req.get('x-request-id');
  const id = inbound !== undefined && SAFE_REQUEST_ID.test(inbound) ? inbound : randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
};
