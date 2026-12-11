/**
 * The `?next=` target after sign-in, limited to paths inside this app. Blocks open redirects
 * such as `?next=https://evil.example`, the protocol-relative `?next=//evil.example`, and
 * `?next=/\evil.example`, which browsers also treat as protocol-relative.
 */
export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return '/';
  }
  return next;
}
