import { useQuery } from '@tanstack/react-query';
import { getMe } from '../../../api/auth';
import { queryKeys } from '../../../lib/query-keys';

/**
 * The session: `data` is the user, or null when signed out. There is no other auth store.
 * Only the route guards read this; pages use useCurrentUser().
 */
export function useMe() {
  return useQuery({ queryKey: queryKeys.me, queryFn: getMe, staleTime: 5 * 60_000 });
}
