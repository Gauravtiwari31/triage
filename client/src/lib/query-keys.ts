import type { ListIncidentsParams } from '../api/incidents';

/** Every TanStack Query key in one place, so invalidation can't drift from the queries. */
export const queryKeys = {
  me: ['me'] as const,
  health: ['health'] as const,
  /** Prefix of every service list: invalidate this after any change to the catalog. */
  services: ['services'] as const,
  serviceList: (includeArchived: boolean) => ['services', { includeArchived }] as const,
  /** Prefix of every incident list. */
  incidents: ['incidents'] as const,
  incidentList: (params: ListIncidentsParams) => ['incidents', params] as const,
  incident: (id: string) => ['incident', id] as const,
  metrics: ['metrics'] as const,
  status: ['status'] as const,
};
