import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  acknowledgeIncident,
  addNote,
  declareIncident,
  editIncident,
  getIncident,
  transitionIncident,
  type EditIncidentInput,
  type Incident,
  type TransitionIncidentInput,
} from '../../../api/incidents';
import { queryKeys } from '../../../lib/query-keys';

/** One incident. Refreshes itself, because teammates work on the same one. */
export function useIncident(id: string) {
  return useQuery({
    queryKey: queryKeys.incident(id),
    queryFn: () => getIncident(id),
    refetchInterval: 30_000,
  });
}

/** Fetches the latest version now, for after a conflict. The page showing it updates too. */
export function useReloadIncident(id: string): () => Promise<Incident> {
  const queryClient = useQueryClient();
  return () =>
    queryClient.fetchQuery({
      queryKey: queryKeys.incident(id),
      queryFn: () => getIncident(id),
      staleTime: 0,
    });
}

/**
 * For every change that answers with the whole incident: shows it at once, and refetches what is
 * worked out from it (the lists, the dashboard numbers and the status page).
 */
function useStoreIncident() {
  const queryClient = useQueryClient();
  return (incident: Incident) => {
    queryClient.setQueryData(queryKeys.incident(incident.id), incident);
    for (const queryKey of [queryKeys.incidents, queryKeys.metrics, queryKeys.status]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

export function useDeclareIncident() {
  return useMutation({ mutationFn: declareIncident, onSuccess: useStoreIncident() });
}

export function useEditIncident(id: string) {
  return useMutation({
    mutationFn: (input: EditIncidentInput) => editIncident(id, input),
    onSuccess: useStoreIncident(),
  });
}

export function useTransitionIncident(id: string) {
  return useMutation({
    mutationFn: (input: TransitionIncidentInput) => transitionIncident(id, input),
    onSuccess: useStoreIncident(),
  });
}

export function useAcknowledge(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => acknowledgeIncident(id),
    onSuccess: useStoreIncident(),
    // It was resolved or deleted in the meantime: show what it is now.
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.incident(id) }),
  });
}

export function useAddNote(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (message: string) => addNote(id, message),
    // The answer is only the new entry, and the incident's version moved on: load it again.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.incident(id) }),
  });
}
