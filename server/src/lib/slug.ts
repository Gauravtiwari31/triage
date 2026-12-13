/**
 * A name's identity for uniqueness checks: "Payments API", "payments  api" and "PAYMENTS-API"
 * all become "payments-api".
 *
 * NFKC first, so look-alike forms (such as full-width letters) compare equal. Then invisible
 * characters (zero-width spaces, soft hyphens, variation selectors) are dropped, so they can't
 * make a look-alike name. Letters, digits and combining marks (the vowel signs of Hindi or Tamil)
 * of any script are kept; every other run of characters becomes a single dash.
 */
export function toSlug(name: string): string {
  return name
    .normalize('NFKC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}
