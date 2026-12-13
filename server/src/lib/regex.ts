/**
 * Makes user text safe to put inside a RegExp: every special character is escaped, so the
 * pattern matches the text literally (".*" finds ".*", not everything) and can't be a ReDoS.
 */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
