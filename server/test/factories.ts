import { hash } from 'bcryptjs';
import type { Express } from 'express';
import request from 'supertest';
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

/** The session cookie from a response's Set-Cookie headers, if any. */
export function sessionCookieFrom(headers: Record<string, unknown>): string | undefined {
  const setCookie = headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : [];
  return cookies.find(
    (cookie): cookie is string =>
      typeof cookie === 'string' && cookie.startsWith('triage_session='),
  );
}
