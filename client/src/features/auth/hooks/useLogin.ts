import { useMutation, useQueryClient } from '@tanstack/react-query';
import { login } from '../../../api/auth';
import { queryKeys } from '../../../lib/query-keys';

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.me, user);
    },
  });
}
