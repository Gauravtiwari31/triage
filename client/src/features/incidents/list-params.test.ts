import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_PARAMS, hasFilters, readListParams, toListSearch } from './list-params';

const SERVICE_ID = '675a1c0e9b1e8a0012ab0001';
const read = (search: string) => readListParams(new URLSearchParams(search));

describe('incident list filters in the address', () => {
  it('gives a plain list a plain address, and back', () => {
    expect(toListSearch(DEFAULT_LIST_PARAMS).toString()).toBe('');
    expect(read('')).toEqual(DEFAULT_LIST_PARAMS);
  });

  it('reads back exactly what it wrote', () => {
    const params = {
      ...DEFAULT_LIST_PARAMS,
      status: ['investigating' as const, 'monitoring' as const],
      severity: ['SEV1' as const],
      service: SERVICE_ID,
      q: 'time & out',
      sort: 'severity' as const,
      page: 3,
    };

    expect(readListParams(toListSearch(params))).toEqual(params);
  });

  it('puts the same filters in the same order, however the link wrote them', () => {
    expect(read('status=resolved,investigating').status).toEqual(['investigating', 'resolved']);
  });

  // The API answers 400 to each of these, which would leave a shared link unusable.
  it.each([
    ['an unknown status', 'status=broken'],
    ['an unknown severity', 'severity=SEV9'],
    ['a service that is not an id', 'service=payments'],
    ['an unknown order', 'sort=title'],
    ['page 0', 'page=0'],
    ['a page that is not whole', 'page=1.5'],
    ['a page that is not a number', 'page=two'],
  ])('ignores %s', (_label, search) => {
    expect(read(search)).toEqual(DEFAULT_LIST_PARAMS);
  });

  it('keeps the good part of a half-wrong filter', () => {
    expect(read('severity=SEV2,SEV9').severity).toEqual(['SEV2']);
  });

  it('cuts a search at the 100 characters the API accepts', () => {
    expect(read(`q=${'a'.repeat(150)}`).q).toHaveLength(100);
  });

  it('counts only what narrows the list as a filter', () => {
    expect(hasFilters({ ...DEFAULT_LIST_PARAMS, sort: 'number', page: 2 })).toBe(false);
    expect(hasFilters({ ...DEFAULT_LIST_PARAMS, q: 'timeout' })).toBe(true);
    expect(hasFilters({ ...DEFAULT_LIST_PARAMS, service: SERVICE_ID })).toBe(true);
  });
});
