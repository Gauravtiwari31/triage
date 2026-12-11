import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { idParamsSchema } from '../src/lib/schemas.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { requestId } from '../src/middleware/request-id.js';
import { inputOf, validate } from '../src/middleware/validate.js';

const schemas = {
  params: idParamsSchema,
  query: z.strictObject({ page: z.coerce.number().int().min(1).default(1) }),
  body: z.strictObject({ email: z.email(), name: z.string().min(2) }),
};

const app = express();
app.use(requestId);
app.use(express.json());
app.post('/things/:id', validate(schemas), (_req, res) => {
  const input = inputOf(res, schemas);
  res.json({ data: input });
});
app.use(errorHandler);

const ID = '675a1c0e9b1e8a0012ab34cd';

describe('validate()', () => {
  it('passes parsed, coerced values to the handler via res.locals.input', async () => {
    const res = await request(app)
      .post(`/things/${ID}?page=3`)
      .send({ email: 'gaurav@example.com', name: 'Gaurav' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      params: { id: ID },
      query: { page: 3 },
      body: { email: 'gaurav@example.com', name: 'Gaurav' },
    });
  });

  it('applies query defaults without touching the read-only req.query', async () => {
    const res = await request(app)
      .post(`/things/${ID}`)
      .send({ email: 'gaurav@example.com', name: 'Gaurav' });

    expect(res.status).toBe(200);
    expect(res.body.data.query).toEqual({ page: 1 });
  });

  it('returns 400 VALIDATION_ERROR with one detail per invalid field', async () => {
    const res = await request(app).post(`/things/${ID}`).send({ email: 'nope', name: 'G' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'email',
      'name',
    ]);
  });

  it('rejects unknown keys (strict objects)', async () => {
    const res = await request(app)
      .post(`/things/${ID}`)
      .send({ email: 'gaurav@example.com', name: 'Gaurav', role: 'admin' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a MongoDB operator object where a string is expected', async () => {
    const res = await request(app)
      .post(`/things/${ID}`)
      .send({ email: { $gt: '' }, name: 'Gaurav' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ path: 'email', message: expect.any(String) }]);
  });

  it('treats a missing body as empty instead of crashing (req.body is undefined in Express 5)', async () => {
    const res = await request(app).post(`/things/${ID}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 INVALID_ID for a malformed path id', async () => {
    const res = await request(app)
      .post('/things/123')
      .send({ email: 'gaurav@example.com', name: 'Gaurav' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'INVALID_ID',
      details: [{ path: 'id', message: expect.any(String) }],
    });
  });

  it('rejects an invalid query value', async () => {
    const res = await request(app)
      .post(`/things/${ID}?page=0`)
      .send({ email: 'gaurav@example.com', name: 'Gaurav' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ path: 'page', message: expect.any(String) }]);
  });
});
