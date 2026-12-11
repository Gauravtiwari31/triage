import type { ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError, type ErrorDetail } from '../lib/errors.js';

interface ErrorResponse {
  status: number;
  code: string;
  message: string;
  details?: ErrorDetail[];
}

const INTERNAL_ERROR: ErrorResponse = {
  status: 500,
  code: 'INTERNAL_ERROR',
  message: 'Something went wrong on our side. Please try again.',
};

const CLIENT_ERRORS: Record<number, { code: string; message: string }> = {
  404: { code: 'NOT_FOUND', message: 'Not found.' },
  415: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported content type.' },
};
const GENERIC_CLIENT_ERROR = {
  code: 'BAD_REQUEST',
  message: 'The request could not be processed.',
};

/** Maps anything thrown in a request to the status, code and message the client sees. */
export function toErrorResponse(err: unknown): ErrorResponse {
  if (err instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Some fields are invalid.',
      details: err.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    };
  }
  if (err instanceof AppError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      ...(err.details && { details: err.details }),
    };
  }
  if (isBodyParserError(err, 'entity.parse.failed')) {
    return { status: 400, code: 'INVALID_JSON', message: 'The request body is not valid JSON.' };
  }
  if (isBodyParserError(err, 'entity.too.large')) {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' };
  }
  if (isDuplicateKeyError(err)) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'value';
    return {
      status: 409,
      code: 'DUPLICATE',
      message: `A record with this ${field} already exists.`,
      details: [{ path: field, message: 'Already in use' }],
    };
  }
  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, code: 'INVALID_ID', message: `Invalid value for ${err.path}.` };
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Some fields are invalid.',
      details: Object.values(err.errors).map((error) => ({
        path: error.path,
        message: error.message,
      })),
    };
  }
  // Other 4xx raised by Express internals (body-parser, serve-static). Keep the status, but only
  // pass the message on when the library marked it safe: serve-static's 404 is `expose: false`
  // because its message contains the file path on the server.
  if (isHttpClientError(err)) {
    const fallback = CLIENT_ERRORS[err.status] ?? GENERIC_CLIENT_ERROR;
    return {
      status: err.status,
      code: fallback.code,
      message: err.expose === true ? err.message : fallback.message,
    };
  }
  return INTERNAL_ERROR;
}

/** Last middleware. Sends the error envelope; 5xx errors are logged with their stack. */
export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const { status, code, message, details } = toErrorResponse(err);
  if (status >= 500) {
    // pino-http logs res.err with the stack and the request id when the response finishes.
    res.err = err instanceof Error ? err : new Error(String(err));
  }

  res.status(status).json({
    error: { code, message, ...(details && { details }), requestId: res.locals.requestId },
  });
};

function isBodyParserError(err: unknown, type: string): boolean {
  return typeof err === 'object' && err !== null && 'type' in err && err.type === type;
}

function isDuplicateKeyError(err: unknown): err is { keyValue?: Record<string, unknown> } {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

/** An http-errors style error (what body-parser and serve-static throw) with a 4xx status. */
function isHttpClientError(err: unknown): err is Error & { status: number; expose?: boolean } {
  return (
    err instanceof Error &&
    'status' in err &&
    typeof err.status === 'number' &&
    err.status >= 400 &&
    err.status < 500
  );
}
