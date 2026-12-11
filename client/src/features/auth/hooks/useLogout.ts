import { useMutation, useQueryClient } from '@tanstack/react-query';
import { logout } from '../../../api/auth';
import { queryKeys } from '../../../lib/query-keys';

/** Signing out only clears state; <RequireAuth> notices the missing user and redirects. */
export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.me, null);
      // Drop everything cached for this user before anyone else signs in on this browser.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== queryKeys.me[0] });
    },
  });
}
