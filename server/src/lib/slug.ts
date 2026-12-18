/**
 * A name's identity for uniqueness checks: "Payments API", "payments  api" and "PAYMENTS-API"
 * all become "payments-api".
 *
 * Invisible characters (zero-width spaces, soft hyphens, variation selectors) are dropped first,
 * so they can't make a look-alike name. Then NFKC makes look-alike forms compare equal: full-width
 * letters, or "é" typed as one character or two. Letters, digits and combining marks (the vowel
 * signs of Hindi or Tamil) of any script are kept; every other run of characters becomes one dash.
 */
export function toSlug(name: string): string {
  return name
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}
