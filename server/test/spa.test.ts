import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import { createTestApp } from './helpers.js';

// Production mode: Express serves the built client next to the API.
describe('serving the built client', () => {
  let clientDist: string;
  let app: Express;

  beforeAll(async () => {
    clientDist = await mkdtemp(path.join(tmpdir(), 'triage-client-'));
    await mkdir(path.join(clientDist, 'assets'));
    await writeFile(path.join(clientDist, 'index.html'), '<!doctype html><title>Triage</title>');
    await writeFile(path.join(clientDist, 'assets', 'index-abc123.js'), 'console.log(1)');
    await writeFile(path.join(clientDist, 'favicon.svg'), '<svg></svg>');
    app = createTestApp({ clientDist });
  });

  afterAll(async () => {
    await rm(clientDist, { recursive: true, force: true });
  });

  it.each(['/', '/incidents/675a1c0e9b1e8a0012ab34cd', '/status'])(
    'deep link %s gets index.html, never cached',
    async (url) => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.text).toContain('<title>Triage</title>');
    },
  );

  it('caches hashed assets for a year as immutable', async () => {
    const res = await request(app).get('/assets/index-abc123.js');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  // BUG-01 regression: serve-static's 404 is flagged `expose: false`, which used to become a 500.
  it('returns 404 for a missing asset, never index.html or the server file path', async () => {
    const res = await request(app).get('/assets/index-missing.js');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Not found.' });
    expect(res.text).not.toContain('ENOENT');
    expect(res.text).not.toContain(path.basename(clientDist));
  });

  it('serves other static files from the client root', async () => {
    const res = await request(app).get('/favicon.svg');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/svg\+xml/);
  });

  it('keeps unknown API routes as JSON 404s (the SPA fallback must not swallow them)', async () => {
    const res = await request(app).get('/api/v1/nope');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('still answers the API', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
  });
});
