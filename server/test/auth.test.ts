import { compare } from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { UserModel } from '../src/modules/users/user.model.js';
import { DEFAULT_PASSWORD, loginAs, makeUser, sessionCookieFrom } from './factories.js';
import { createTestApp, TEST_AUTH } from './helpers.js';

const REGISTER = '/api/v1/auth/register';
const LOGIN = '/api/v1/auth/login';
const LOGOUT = '/api/v1/auth/logout';
const ME = '/api/v1/auth/me';

const validRegistration = {
  name: 'Gaurav Tiwari',
  email: 'gaurav@example.com',
  password: 'a-long-enough-password',
};

describe('auth', () => {
  const app = createTestApp();

  describe('POST /auth/register', () => {
    it('AUTH-01: creates a responder, sets an httpOnly session cookie and stores only a hash', async () => {
      const res = await request(app)
        .post(REGISTER)
        .send({ ...validRegistration, email: '  Gaurav@Example.COM ' });

      expect(res.status).toBe(201);
      expect(res.body.data).toEqual({
        id: expect.stringMatching(/^[a-f\d]{24}$/),
        name: 'Gaurav Tiwari',
        email: 'gaurav@example.com',
        role: 'responder',
        createdAt: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toContain('password');

      const cookie = sessionCookieFrom(res.headers);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      expect(cookie).toMatch(/Path=\//);
      expect(cookie).toMatch(/Max-Age=3600/);
      expect(cookie).not.toMatch(/Secure/);

      const stored = await UserModel.findById(res.body.data.id).select('+passwordHash');
      expect(stored).not.toBeNull();
      expect(stored?.email).toBe('gaurav@example.com');
      expect(stored?.passwordHash).not.toBe(validRegistration.password);
      expect(await compare(validRegistration.password, stored?.passwordHash ?? '')).toBe(true);
    });

    it('marks the cookie Secure when secure cookies are on (production)', async () => {
      const res = await request(createTestApp({ auth: { ...TEST_AUTH, secureCookies: true } }))
        .post(REGISTER)
        .send(validRegistration);

      expect(res.status).toBe(201);
      expect(sessionCookieFrom(res.headers)).toMatch(/Secure/);
    });

    it('cannot be used to make yourself an admin', async () => {
      const res = await request(app)
        .post(REGISTER)
        .send({ ...validRegistration, role: 'admin' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(await UserModel.countDocuments()).toBe(0);
    });

    it('AUTH-02: rejects an email that is already registered, ignoring case', async () => {
      await makeUser({ email: 'gaurav@example.com' });

      const res = await request(app)
        .post(REGISTER)
        .send({ ...validRegistration, email: 'GAURAV@example.com' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'EMAIL_TAKEN',
        details: [{ path: 'email', message: expect.any(String) }],
      });
      expect(sessionCookieFrom(res.headers)).toBeUndefined();
      expect(await UserModel.countDocuments()).toBe(1);
    });

    it('lets exactly one of two simultaneous sign-ups with the same email win', async () => {
      const [first, second] = await Promise.all([
        request(app).post(REGISTER).send(validRegistration),
        request(app).post(REGISTER).send(validRegistration),
      ]);

      expect([first.status, second.status].sort()).toEqual([201, 409]);
      expect(await UserModel.countDocuments({ email: validRegistration.email })).toBe(1);
    });

    it.each([
      ['an invalid email', { email: 'not-an-email' }, 'email'],
      ['a short password', { password: 'short' }, 'password'],
      ['a password over 72 bytes', { password: 'é'.repeat(40) }, 'password'],
      ['a one-letter name', { name: 'G' }, 'name'],
    ])('AUTH-03: rejects %s with a field-level detail', async (_label, override, path) => {
      const res = await request(app)
        .post(REGISTER)
        .send({ ...validRegistration, ...override });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual([{ path, message: expect.any(String) }]);
      expect(await UserModel.countDocuments()).toBe(0);
    });
  });

  describe('POST /auth/login', () => {
    it('AUTH-04: gives the same 401 for a wrong password and for an unknown email', async () => {
      await makeUser({ email: 'gaurav@example.com' });

      const wrongPassword = await request(app)
        .post(LOGIN)
        .send({ email: 'gaurav@example.com', password: 'not-the-password' });
      const unknownEmail = await request(app)
        .post(LOGIN)
        .send({ email: 'nobody@example.com', password: 'not-the-password' });

      for (const res of [wrongPassword, unknownEmail]) {
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
        expect(sessionCookieFrom(res.headers)).toBeUndefined();
      }
      expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
    });

    it('AUTH-05: signs in (email is case-insensitive) and the session works for /me', async () => {
      const user = await makeUser({ email: 'gaurav@example.com' });
      const agent = request.agent(app);

      const login = await agent
        .post(LOGIN)
        .send({ email: 'Gaurav@Example.com', password: DEFAULT_PASSWORD });

      expect(login.status).toBe(200);
      expect(login.body.data).toMatchObject({ id: user.id, email: 'gaurav@example.com' });
      expect(sessionCookieFrom(login.headers)).toMatch(/HttpOnly/);

      const me = await agent.get(ME);
      expect(me.status).toBe(200);
      expect(me.body.data).toEqual(login.body.data);
    });

    it('AUTH-08: rejects a MongoDB operator object instead of a string', async () => {
      await makeUser({ email: 'gaurav@example.com' });

      const res = await request(app)
        .post(LOGIN)
        .send({ email: { $gt: '' }, password: { $gt: '' } });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(sessionCookieFrom(res.headers)).toBeUndefined();
    });

    it('ignores a non-JSON body, so a cross-site HTML form cannot log anyone in', async () => {
      await makeUser({ email: 'gaurav@example.com' });

      const res = await request(app)
        .post(LOGIN)
        .set('Content-Type', 'text/plain')
        .send(JSON.stringify({ email: 'gaurav@example.com', password: DEFAULT_PASSWORD }));

      expect(res.status).toBe(400);
      expect(sessionCookieFrom(res.headers)).toBeUndefined();
    });
  });

  describe('GET /auth/me', () => {
    it('AUTH-06: 401 without a session cookie', async () => {
      const res = await request(app).get(ME);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it.each([
      [
        'a tampered token',
        (id: string) => `${jwt.sign({}, TEST_AUTH.jwtSecret, { subject: id })}x`,
      ],
      [
        'an expired token',
        (id: string) =>
          jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, TEST_AUTH.jwtSecret, {
            subject: id,
          }),
      ],
      [
        'a token signed with another secret',
        (id: string) =>
          jwt.sign({}, 'some-other-secret-that-is-32-characters-long', { subject: id }),
      ],
      [
        'an unsigned (alg: none) token',
        (id: string) => jwt.sign({}, '', { subject: id, algorithm: 'none' }),
      ],
    ])('AUTH-06: 401 and clears the cookie for %s', async (_label, makeToken) => {
      const user = await makeUser();

      const res = await request(app)
        .get(ME)
        .set('Cookie', `triage_session=${makeToken(user.id)}`);

      expect(res.status).toBe(401);
      expect(sessionCookieFrom(res.headers)).toMatch(/Expires=Thu, 01 Jan 1970/);
    });

    it('AUTH-06: 401 once the account behind a valid token is gone', async () => {
      const { agent, user } = await loginAs(app);
      await UserModel.deleteOne({ _id: user._id });

      const res = await agent.get(ME);

      expect(res.status).toBe(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('AUTH-07: clears the cookie, after which /me is 401', async () => {
      const { agent } = await loginAs(app);

      const res = await agent.post(LOGOUT);

      expect(res.status).toBe(204);
      expect(sessionCookieFrom(res.headers)).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect((await agent.get(ME)).status).toBe(401);
    });

    it('is safe to call without a session', async () => {
      expect((await request(app).post(LOGOUT)).status).toBe(204);
    });
  });

  describe('rate limit', () => {
    it('AUTH-09: answers 429 RATE_LIMITED on the request after the limit, across login and register', async () => {
      const limited = createTestApp({ authRateLimit: { windowMs: 60_000, limit: 3 } });
      const attempt = { email: 'nobody@example.com', password: 'wrong-password' };

      const statuses = [];
      statuses.push((await request(limited).post(LOGIN).send(attempt)).status);
      statuses.push((await request(limited).post(LOGIN).send(attempt)).status);
      statuses.push((await request(limited).post(REGISTER).send({})).status);
      const blocked = await request(limited).post(LOGIN).send(attempt);

      expect(statuses).toEqual([401, 401, 400]);
      expect(blocked.status).toBe(429);
      expect(blocked.body.error).toMatchObject({
        code: 'RATE_LIMITED',
        requestId: blocked.headers['x-request-id'],
      });
      expect(blocked.headers['ratelimit-policy']).toBeDefined();

      // Only login/register are limited.
      expect((await request(limited).get(ME)).status).toBe(401);
    });
  });
});
