import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError } from '../src/lib/errors.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { requestId } from '../src/middleware/request-id.js';

// A real model with a unique index, so the duplicate-key case is a genuine E11000 from MongoDB.
const Probe = mongoose.model(
  'ErrorHandlerProbe',
  new mongoose.Schema({ email: { type: String, unique: true, required: true } }),
);

function appThatThrows(thrower: () => unknown) {
  const app = express();
  app.use(requestId);
  app.get('/boom', async () => {
    await thrower();
  });
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  beforeAll(async () => {
    await Probe.init();
  });

  it('sends an AppError with its own status, code and details', async () => {
    const res = await request(
      appThatThrows(() => {
        throw new ConflictError('This incident changed since you loaded it.', {
          code: 'VERSION_CONFLICT',
          details: [{ path: 'version', message: 'expected 3, current 4' }],
        });
      }),
    ).get('/boom');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'VERSION_CONFLICT',
        message: 'This incident changed since you loaded it.',
        details: [{ path: 'version', message: 'expected 3, current 4' }],
        requestId: res.headers['x-request-id'],
      },
    });
  });

  it.each([
    [new NotFoundError('Incident not found'), 404, 'NOT_FOUND'],
    [new ForbiddenError(), 403, 'FORBIDDEN'],
  ])('uses the subclass defaults (%s)', async (error, status, code) => {
    const res = await request(
      appThatThrows(() => {
        throw error;
      }),
    ).get('/boom');

    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
    expect(res.body.error).not.toHaveProperty('details');
  });

  it('maps a real duplicate-key error (E11000) to 409 DUPLICATE naming the field', async () => {
    await Probe.create({ email: 'taken@example.com' });

    const res = await request(
      appThatThrows(() => Probe.create({ email: 'taken@example.com' })),
    ).get('/boom');

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'DUPLICATE',
      details: [{ path: 'email', message: 'Already in use' }],
    });
    expect(await Probe.countDocuments()).toBe(1);
  });

  it('maps a Mongoose CastError to 400 INVALID_ID', async () => {
    const res = await request(appThatThrows(() => Probe.findById('not-an-id'))).get('/boom');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });

  it('maps a Mongoose ValidationError to 400 VALIDATION_ERROR with field details', async () => {
    const res = await request(appThatThrows(() => Probe.create({}))).get('/boom');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(res.body.error.details).toEqual([{ path: 'email', message: expect.any(String) }]);
  });

  it('hides unexpected errors behind a generic 500 with no stack or internals', async () => {
    const res = await request(
      appThatThrows(() => {
        throw new Error('connection string mongodb://secret@host leaked');
      }),
    ).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side. Please try again.',
      requestId: res.headers['x-request-id'],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/secret|stack|at /);
  });
});
