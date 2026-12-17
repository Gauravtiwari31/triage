import mongoose from 'mongoose';

/**
 * Makes user text safe to put inside a pattern: every special character is escaped, so the
 * pattern matches the text literally (".*" finds ".*", not everything) and can't be a ReDoS.
 * NUL is written as `\x00`, because MongoDB refuses a pattern that holds a raw NUL byte.
 */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\0', '\\x00');
}

/**
 * A query filter for "contains this text, ignoring case": `find({ name: containsText(q) })`.
 *
 * The pattern is sent as a string, not as a RegExp. JavaScript rewrites a line separator
 * (U+2028 or U+2029) inside a RegExp as `\u2028`, an escape MongoDB refuses to run.
 */
export function containsText(text: string) {
  return mongoose.trusted({ $regex: escapeRegex(text), $options: 'i' });
}
