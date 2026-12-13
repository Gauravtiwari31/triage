import { hash } from 'bcryptjs';
import type { Express } from 'express';
import type { Types } from 'mongoose';
import request from 'supertest';
import { nextSequence } from '../src/db/counter.model.js';
import { toSlug } from '../src/lib/slug.js';
import { IncidentModel, type Incident } from '../src/modules/incidents/incident.model.js';
import { ServiceModel, type ServiceTier } from '../src/modules/services/service.model.js';
import { UserModel, type Role } from '../src/modules/users/user.model.js';
import { TEST_AUTH } from './helpers.js';

export const DEFAULT_PASSWORD = 'correct-horse-battery';

let sequence = 0;

interface MakeUserOptions {
  role?: Role;
  name?: string;
  email?: string;
  password?: string;
}

/** Inserts a user straight into the DB (faster than going through the API). */
export async function makeUser({
  role = 'responder',
  name,
  email,
  password = DEFAULT_PASSWORD,
}: MakeUserOptions = {}) {
  sequence += 1;
  return UserModel.create({
    name: name ?? `Test User ${sequence}`,
    email: email ?? `user${sequence}@example.com`,
    role,
    passwordHash: await hash(password, TEST_AUTH.bcryptRounds),
  });
}

/** A Supertest agent that holds a real session cookie for a new user with the given role. */
export async function loginAs(app: Express, role: Role = 'responder') {
  const user = await makeUser({ role });
  const agent = request.agent(app);
  await agent
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: DEFAULT_PASSWORD })
    .expect(200);
  return { agent, user };
}

interface MakeServiceOptions {
  name?: string;
  tier?: ServiceTier;
  isArchived?: boolean;
  createdBy?: Types.ObjectId;
}

/** Inserts a service straight into the DB. */
export async function makeService({
  name,
  tier = 'standard',
  isArchived = false,
  createdBy,
}: MakeServiceOptions = {}) {
  sequence += 1;
  const serviceName = name ?? `Service ${sequence}`;
  return ServiceModel.create({
    name: serviceName,
    slug: toSlug(serviceName),
    tier,
    isArchived,
    createdBy: createdBy ?? (await makeUser({ role: 'admin' }))._id,
  });
}

/** Inserts an incident straight into the DB, numbered by the real counter. Override any field. */
export async function makeIncident(overrides: Partial<Incident> = {}) {
  const createdBy = overrides.createdBy ?? (await makeUser())._id;
  const startedAt = overrides.startedAt ?? new Date();
  return IncidentModel.create({
    number: await nextSequence('incident'),
    title: 'Something is broken',
    severity: 'SEV3',
    status: 'investigating',
    services: overrides.services ?? [(await makeService())._id],
    createdBy,
    startedAt,
    timeline: [
      {
        type: 'declared',
        visibility: 'internal',
        author: createdBy,
        authorName: 'Test User',
        at: startedAt,
      },
    ],
    ...overrides,
  });
}

/** The session cookie from a response's Set-Cookie headers, if any. */
export function sessionCookieFrom(headers: Record<string, unknown>): string | undefined {
  const setCookie = headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : [];
  return cookies.find(
    (cookie): cookie is string =>
      typeof cookie === 'string' && cookie.startsWith('triage_session='),
  );
}
