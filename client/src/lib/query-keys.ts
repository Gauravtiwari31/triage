/** Every TanStack Query key in one place, so invalidation can't drift from the queries. */
export const queryKeys = {
  me: ['me'] as const,
  health: ['health'] as const,
};
