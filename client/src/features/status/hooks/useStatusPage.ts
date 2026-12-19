import { useQuery } from '@tanstack/react-query';
import { getStatusPage } from '../../../api/status';
import { queryKeys } from '../../../lib/query-keys';

/** Refreshes itself every minute, so a page left open keeps up with the incident. */
export function useStatusPage() {
  return useQuery({ queryKey: queryKeys.status, queryFn: getStatusPage, refetchInterval: 60_000 });
}
