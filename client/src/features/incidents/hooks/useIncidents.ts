import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listIncidents, type ListIncidentsParams } from '../../../api/incidents';
import { queryKeys } from '../../../lib/query-keys';

/**
 * One page of incidents. Refreshes itself like a single incident does, and keeps the old rows on
 * screen while new filters load, so the page doesn't jump with every click.
 */
export function useIncidents(params: ListIncidentsParams) {
  return useQuery({
    queryKey: queryKeys.incidentList(params),
    queryFn: () => listIncidents(params),
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  });
}
