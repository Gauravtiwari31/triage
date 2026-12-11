import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.js';

describe('error handling', () => {
  const app = createTestApp();

  it('ERR-01: malformed JSON → 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"title": ');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'INVALID_JSON' });
  });

  it.each(['/api/v1/nope', '/api/nope', '/api'])(
    'ERR-02: unknown API route %s → JSON 404, not HTML',
    async (path) => {
      const res = await request(app).get(path);

      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body.error).toMatchObject({ code: 'ROUTE_NOT_FOUND' });
    },
  );

  it('ERR-03: a body over 100 kb → 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .send({ description: 'x'.repeat(101 * 1024) });

    expect(res.status).toBe(413);
    expect(res.body.error).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });

  it('ERR-04: every error body carries the same requestId as its X-Request-Id header', async () => {
    const responses = await Promise.all([
      request(app).get('/api/v1/nope'),
      request(app).post('/api/v1/health').set('Content-Type', 'application/json').send('{'),
      request(app)
        .post('/api/v1/health')
        .send({ description: 'x'.repeat(101 * 1024) }),
    ]);

    for (const res of responses) {
      const header = res.headers['x-request-id'];
      expect(header).toMatch(/^[0-9a-f-]{36}$/);
      expect(res.body.error.requestId).toBe(header);
    }
  });

  it('reuses a safe inbound X-Request-Id and replaces an unsafe one', async () => {
    const safe = await request(app).get('/api/v1/nope').set('X-Request-Id', 'edge-abc.123');
    expect(safe.headers['x-request-id']).toBe('edge-abc.123');
    expect(safe.body.error.requestId).toBe('edge-abc.123');

    const unsafe = await request(app).get('/api/v1/nope').set('X-Request-Id', 'bad id with spaces');
    expect(unsafe.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
