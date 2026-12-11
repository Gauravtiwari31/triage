export interface ErrorDetail {
  path: string;
  message: string;
}

interface AppErrorOptions {
  code?: string;
  details?: ErrorDetail[];
}

/**
 * An error the API means to send. It carries its HTTP status and a machine-readable code;
 * the central error handler turns it into the `{ error: { ... } }` envelope.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ErrorDetail[] | undefined;

  constructor(status: number, code: string, message: string, details?: ErrorDetail[]) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, { code = 'BAD_REQUEST', details }: AppErrorOptions = {}) {
    super(400, code, message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = 'You need to sign in to do this.',
    { code = 'UNAUTHENTICATED', details }: AppErrorOptions = {},
  ) {
    super(401, code, message, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = 'You do not have permission to do this.',
    { code = 'FORBIDDEN', details }: AppErrorOptions = {},
  ) {
    super(403, code, message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, { code = 'NOT_FOUND', details }: AppErrorOptions = {}) {
    super(404, code, message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, { code = 'CONFLICT', details }: AppErrorOptions = {}) {
    super(409, code, message, details);
  }
}
