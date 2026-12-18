import { randomBytes } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../src/db/mongoose.js';
import { DEMO_DEV_PASSWORDS, DEMO_USERS, seedDemoData } from './demo-seed.js';

// npm run dev:demo: the API on an in-memory MongoDB filled with demo data.
// Nothing to install or configure, and everything is gone when you stop it.
// (The first run downloads a MongoDB binary; later runs reuse it.)

const mongod = await MongoMemoryServer.create();
const uri = mongod.getUri('triage');

await connectDatabase(uri);
const summary = await seedDemoData({
  adminPassword: DEMO_DEV_PASSWORDS.admin,
  responderPassword: DEMO_DEV_PASSWORDS.responder,
  bcryptRounds: 12,
  now: new Date(),
});
await disconnectDatabase();

process.env.MONGODB_URI = uri;
process.env.NODE_ENV ??= 'development';
// A fresh secret per run: sessions end when the demo stops, like the data does.
process.env.JWT_SECRET ??= randomBytes(48).toString('base64url');

console.log(
  [
    `Demo data: ${summary.services} services, ${summary.incidents} incidents (${summary.openIncidents} open).`,
    `Sign in as ${DEMO_USERS.responder.email} / ${DEMO_DEV_PASSWORDS.responder}`,
    `        or ${DEMO_USERS.admin.email} / ${DEMO_DEV_PASSWORDS.admin}`,
  ].join('\n'),
);

// The normal server entry point, now pointed at the in-memory database.
await import('../src/server.js');
