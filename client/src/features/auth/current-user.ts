import { createContext, use } from 'react';
import type { User } from '../../api/auth';

/**
 * Provided by <RequireAuth> only once a user is known. Pages read the user from here, not from
 * the ['me'] query: during sign-out that query turns null a moment before the guard redirects,
 * and a page re-rendering in that moment must still see a user.
 */
export const CurrentUserContext = createContext<User | null>(null);

/** The signed-in user. Only for components rendered inside <RequireAuth>. */
export function useCurrentUser(): User {
  const user = use(CurrentUserContext);
  if (!user) {
    throw new Error('useCurrentUser() was called outside <RequireAuth>.');
  }
  return user;
}
