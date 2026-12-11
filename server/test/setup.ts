import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../src/db/mongoose.js';

// A database per test file lets files run in parallel against the same mongod.
beforeAll(async () => {
  await connectDatabase(inject('mongoUri'), { dbName: `test-${randomUUID()}` });
  // Build every unique index up front, so duplicate-key tests can't race the index build.
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
});

beforeEach(async () => {
  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
  );
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDatabase();
});
