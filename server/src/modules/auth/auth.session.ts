import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AuthConfig } from './auth.config.js';

export const SESSION_COOKIE = 'triage_session';
const ALGORITHM = 'HS256';

/** A signed JWT that only says who the user is; role is read fresh from the DB per request. */
export function signSessionToken(userId: string, config: AuthConfig): string {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: ALGORITHM,
    subject: userId,
    expiresIn: config.sessionTtlSeconds,
  });
}

/** The user id from a valid, unexpired token; null for anything else (tampered, expired, junk). */
export function verifySessionToken(token: string, jwtSecret: string): string | null {
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: [ALGORITHM] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

// httpOnly: page scripts can't read it, so XSS can't steal it.
// sameSite lax: not sent on cross-site POSTs, which (with a JSON-only API) blocks CSRF.
function cookieOptions(config: AuthConfig): CookieOptions {
  return { httpOnly: true, secure: config.secureCookies, sameSite: 'lax', path: '/' };
}

export function setSessionCookie(res: Response, token: string, config: AuthConfig): void {
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(config),
    maxAge: config.sessionTtlSeconds * 1000,
  });
}

export function clearSessionCookie(res: Response, config: AuthConfig): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions(config));
}
