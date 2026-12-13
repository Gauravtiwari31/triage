import type { RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';
import type { AuthConfig } from '../modules/auth/auth.config.js';
import {
  clearSessionCookie,
  SESSION_COOKIE,
  verifySessionToken,
} from '../modules/auth/auth.session.js';
import type { Role } from '../modules/users/user.model.js';
import { findUserById, type UserDto } from '../modules/users/users.service.js';

/**
 * Lets the request through only with a valid session cookie for a user that still exists.
 * The user is loaded from the DB each time, so a changed role or a deleted account
 * takes effect immediately rather than when the token expires.
 */
export function createRequireAuth(config: AuthConfig): RequestHandler {
  return async (req, res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || token === '') {
      throw new UnauthorizedError();
    }

    const userId = verifySessionToken(token, config.jwtSecret);
    const user = userId === null ? null : await findUserById(userId);
    if (!user) {
      clearSessionCookie(res, config);
      throw new UnauthorizedError('Your session has expired. Please sign in again.');
    }

    res.locals.user = user;
    next();
  };
}

/** Use after requireAuth. Responds 403 unless the user has one of the roles. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(currentUser(res).role)) {
      throw new ForbiddenError();
    }
    next();
  };
}

/** The signed-in user, set by requireAuth. */
export function currentUser(res: Response): UserDto {
  const { user } = res.locals;
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}
