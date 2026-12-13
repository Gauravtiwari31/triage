import type { UserDto } from '../modules/users/users.service.js';

// Typed res.locals for this app. Express merges this interface into every Response.
declare global {
  namespace Express {
    interface Locals {
      /** Set by the requestId middleware; echoed in X-Request-Id and in every error body. */
      requestId: string;
      /** Set by validate(); read it through inputOf() for a typed view. */
      input?: unknown;
      /** Set by requireAuth; read it through currentUser(). */
      user?: UserDto;
    }
  }
}

export {};
