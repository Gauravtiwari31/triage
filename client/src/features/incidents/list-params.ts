import {
  INCIDENT_SORTS,
  INCIDENT_STATUSES,
  SEVERITIES,
  type ListIncidentsParams,
} from '../../api/incidents';

const PAGE_SIZE = 20;

/** The list with nothing chosen: newest first, from the first page. */
export const DEFAULT_LIST_PARAMS: ListIncidentsParams = {
  status: [],
  severity: [],
  service: '',
  q: '',
  sort: '-startedAt',
  page: 1,
  limit: PAGE_SIZE,
};

/** The allowed words in a comma-separated value, always in the same order. */
function knownWords<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  const words = new Set<string>(value?.split(','));
  return allowed.filter((word) => words.has(word));
}

/**
 * Reads the filters from the address, so a view can be shared and survives a refresh. Anything
 * the API would refuse (an old link, a typo in the address bar) falls back to its default.
 */
export function readListParams(search: URLSearchParams): ListIncidentsParams {
  const service = search.get('service') ?? '';
  const page = Number(search.get('page'));
  return {
    status: knownWords(search.get('status'), INCIDENT_STATUSES),
    severity: knownWords(search.get('severity'), SEVERITIES),
    service: /^[0-9a-f]{24}$/i.test(service) ? service : '',
    q: (search.get('q') ?? '').trim().slice(0, 100),
    sort: INCIDENT_SORTS.find((sort) => sort === search.get('sort')) ?? DEFAULT_LIST_PARAMS.sort,
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
    limit: PAGE_SIZE,
  };
}

/** The address for these filters. Defaults are left out, so a plain list has a plain address. */
export function toListSearch(params: ListIncidentsParams): URLSearchParams {
  const { status, severity, service, q, sort, page } = params;
  return new URLSearchParams({
    ...(status.length > 0 && { status: status.join(',') }),
    ...(severity.length > 0 && { severity: severity.join(',') }),
    ...(service && { service }),
    ...(q && { q }),
    ...(sort !== DEFAULT_LIST_PARAMS.sort && { sort }),
    ...(page > 1 && { page: String(page) }),
  });
}

/** Whether anything narrows the list down. Sorting and paging don't. */
export function hasFilters({ status, severity, service, q }: ListIncidentsParams): boolean {
  return status.length > 0 || severity.length > 0 || service !== '' || q !== '';
}
