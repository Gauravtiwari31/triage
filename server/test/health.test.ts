import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it, inject } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../src/db/mongoose.js';
import { createTestApp } from './helpers.js';

describe('GET /api/v1/health', () => {
  const app = createTestApp();

  it('reports ok with the database up', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('sends the helmet security headers and hides Express', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('returns 503 DB_UNAVAILABLE while MongoDB is disconnected', async () => {
    const dbName = mongoose.connection.name;
    await disconnectDatabase();
    try {
      const res = await request(app).get('/api/v1/health');

      expect(res.status).toBe(503);
      expect(res.body.error).toMatchObject({ code: 'DB_UNAVAILABLE' });
    } finally {
      await connectDatabase(inject('mongoUri'), { dbName });
    }
  });
});
