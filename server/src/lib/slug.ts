/**
 * A name's identity for uniqueness checks: "Payments API", "payments  api" and "PAYMENTS-API"
 * all become "payments-api".
 *
 * NFKC first, so look-alike forms (such as full-width letters) compare equal. Letters and digits
 * of any script are kept; every other run of characters becomes a single dash.
 */
export function toSlug(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}
