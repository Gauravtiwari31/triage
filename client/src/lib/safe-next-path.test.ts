import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next-path';

describe('safeNextPath', () => {
  it.each(['/', '/incidents?status=open', '/incidents/675a1c0e9b1e8a0012ab34cd'])(
    'keeps the in-app path %s',
    (path) => {
      expect(safeNextPath(path)).toBe(path);
    },
  );

  it.each([null, '', 'incidents', 'https://evil.example', '//evil.example', '/\\evil.example'])(
    'falls back to / for %j',
    (next) => {
      expect(safeNextPath(next)).toBe('/');
    },
  );
});
