import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createService,
  deleteService,
  getServices,
  updateService,
  type ServiceInput,
} from '../../../api/services';
import { queryKeys } from '../../../lib/query-keys';

export function useServices(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.serviceList(includeArchived),
    queryFn: () => getServices(includeArchived),
  });
}

/** The catalog feeds its own lists, the declare form and the status page. */
function useRefreshCatalog() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.services });
    void queryClient.invalidateQueries({ queryKey: queryKeys.status });
  };
}

/** Adds a service, or changes it when `id` is given. */
export function useSaveService(id?: string) {
  return useMutation({
    mutationFn: (input: ServiceInput) => (id ? updateService(id, input) : createService(input)),
    onSuccess: useRefreshCatalog(),
  });
}

export function useArchiveService() {
  return useMutation({
    mutationFn: ({ id, isArchived }: { id: string; isArchived: boolean }) =>
      updateService(id, { isArchived }),
    onSuccess: useRefreshCatalog(),
  });
}

export function useDeleteService() {
  return useMutation({ mutationFn: deleteService, onSuccess: useRefreshCatalog() });
}
