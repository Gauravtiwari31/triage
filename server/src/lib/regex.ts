/**
 * Makes user text safe to put inside a RegExp: every special character is escaped, so the
 * pattern matches the text literally (".*" finds ".*", not everything) and can't be a ReDoS.
 * NUL is written as `\x00`, because MongoDB refuses a pattern that holds a raw NUL byte.
 */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\0', '\\x00');
}
