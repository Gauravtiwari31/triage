import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/**
 * The `page` and `limit` every offset-paginated list takes (docs/API.md, decision D12), to spread
 * into a route's query schema: `z.strictObject({ ...paginationFields, ... })`.
 *
 * Query values arrive as strings, so both coerce. `.default()` answers a missing parameter before
 * the coercion runs, so leaving one out is not the same as sending an empty one.
 */
export const paginationFields = {
  page: z.coerce
    .number({ error: 'Use a page number from 1' })
    .int({ error: 'Use a whole page number' })
    .min(1, { error: 'Pages start at 1' })
    .default(1),
  limit: z.coerce
    .number({ error: `Use a page size from 1 to ${MAX_PAGE_SIZE}` })
    .int({ error: 'Use a whole page size' })
    .min(1, { error: `Use a page size from 1 to ${MAX_PAGE_SIZE}` })
    .max(MAX_PAGE_SIZE, { error: `Use a page size from 1 to ${MAX_PAGE_SIZE}` })
    .default(DEFAULT_PAGE_SIZE),
};

/** What a validated query carries once `paginationFields` has parsed it. */
export interface PageParams {
  page: number;
  limit: number;
}

export interface PageMeta extends PageParams {
  total: number;
  totalPages: number;
}

/** How many documents to skip to reach the start of the page. */
export function skipFor({ page, limit }: PageParams): number {
  return (page - 1) * limit;
}

/**
 * The `meta` beside a paginated `data`. With nothing to show `totalPages` is 0, not 1: there is
 * no page to ask for.
 */
export function pageMeta({ page, limit }: PageParams, total: number): PageMeta {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}
