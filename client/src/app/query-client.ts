import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/http';

const MAX_RETRIES = 2;

/** Retry network blips and 5xx responses. A 4xx will not change on retry, so fail fast. */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry },
      mutations: { retry: false },
    },
  });
}
