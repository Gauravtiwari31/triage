import { useMutation, useQueryClient } from '@tanstack/react-query';
import { register } from '../../../api/auth';
import { queryKeys } from '../../../lib/query-keys';

/** Registering also signs you in: the server sets the session cookie. */
export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: register,
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.me, user);
    },
  });
}
