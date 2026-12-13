import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/http';
import { queryKeys } from '../lib/query-keys';

const MAX_RETRIES = 2;

/** Retry network blips and 5xx responses. A 4xx will not change on retry, so fail fast. */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  // When any request finds the session gone, forget the user. <RequireAuth> then sends the
  // browser to /login?next=<current page>. (A failed login is INVALID_CREDENTIALS, not this.)
  const forgetUserIfSessionExpired = (error: Error): void => {
    if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHENTICATED') {
      queryClient.setQueryData(queryKeys.me, null);
    }
  };

  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: forgetUserIfSessionExpired }),
    mutationCache: new MutationCache({ onError: forgetUserIfSessionExpired }),
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry },
      mutations: { retry: false },
    },
  });
  return queryClient;
}
