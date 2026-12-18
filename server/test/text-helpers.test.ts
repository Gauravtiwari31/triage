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
    // Vowel signs are combining marks and belong to the word.
    ['भुगतान सेवा', 'भुगतान-सेवा'],
    ['தமிழ் API', 'தமிழ்-api'],
    // Invisible characters are dropped, so they can't make a look-alike name.
    ['Payments API\u{FE0F}', 'payments-api'],
    ['Pay\u{00AD}ments\u{200B} API', 'payments-api'],
    // Dropped before letters and accents are joined, so one can't keep "e" and its accent apart.
    ['Cafe\u{200B}\u{0301} Orders', 'café-orders'],
    ['\u{3164}\u{3164}', ''],
  ])('%j → %j', (name, slug) => {
    expect(toSlug(name)).toBe(slug);
  });

  it('keeps different names in scripts with vowel signs apart', () => {
    expect(toSlug('सेवा')).not.toBe(toSlug('सावा'));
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

  it('writes NUL as an escape, since MongoDB refuses a raw NUL in a pattern', () => {
    const escaped = escapeRegex('a\0b');

    expect(escaped).not.toContain('\0');
    expect(new RegExp(escaped).test('xa\0bx')).toBe(true);
  });

  it('keeps digits after a NUL out of the escape', () => {
    // Written as \0, a following "12" would turn into the octal escape \012, a line feed.
    expect(new RegExp(escapeRegex('a\x0012')).test('a\x0012')).toBe(true);
    expect(new RegExp(escapeRegex('a\x0012')).test('a\n')).toBe(false);
  });
});
