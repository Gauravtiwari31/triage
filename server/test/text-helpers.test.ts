import { describe, expect, it } from 'vitest';
import { escapeRegex } from '../src/lib/regex.js';
import { toSlug } from '../src/lib/slug.js';

describe('toSlug', () => {
  it.each([
    ['Payments API', 'payments-api'],
    ['  payments   api ', 'payments-api'],
    ['PAYMENTS-API', 'payments-api'],
    ['Auth / Login (v2)', 'auth-login-v2'],
    ['Ｐａｙｍｅｎｔｓ', 'payments'],
    ['Café Orders', 'café-orders'],
    ['--- ...', ''],
  ])('%j → %j', (name, slug) => {
    expect(toSlug(name)).toBe(slug);
  });
});

describe('escapeRegex', () => {
  it('makes every special character match itself', () => {
    const text = 'a.b*c+d?e^f$g{h}i(j)k|l[m]n\\o';

    const pattern = new RegExp(`^${escapeRegex(text)}$`);

    expect(pattern.test(text)).toBe(true);
    expect(pattern.test('aXb*c+d?e^f$g{h}i(j)k|l[m]n\\o')).toBe(false);
  });

  it('turns ".*" into a literal search', () => {
    expect(new RegExp(escapeRegex('.*')).test('anything')).toBe(false);
    expect(new RegExp(escapeRegex('.*')).test('glob .* here')).toBe(true);
  });
});
