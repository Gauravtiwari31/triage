import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRequireAuth, requireRole } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { requestId } from '../src/middleware/request-id.js';
import { signSessionToken } from '../src/modules/auth/auth.session.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { makeUser } from './factories.js';
import { TEST_AUTH } from './helpers.js';

const app = express();
app.use(requestId);
app.use(cookieParser());
app.get('/admin-only', createRequireAuth(TEST_AUTH), requireRole('admin'), (_req, res) => {
  res.json({ data: { ok: true } });
});
app.use(errorHandler);

function sessionFor(userId: string): string {
  return `triage_session=${signSessionToken(userId, TEST_AUTH)}`;
}

describe('requireRole', () => {
  it('lets an admin through', async () => {
    const admin = await makeUser({ role: 'admin' });

    const res = await request(app).get('/admin-only').set('Cookie', sessionFor(admin.id));

    expect(res.status).toBe(200);
  });

  it('answers 403 FORBIDDEN for a responder', async () => {
    const responder = await makeUser({ role: 'responder' });

    const res = await request(app).get('/admin-only').set('Cookie', sessionFor(responder.id));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('answers 401 before checking the role when there is no session', async () => {
    const res = await request(app).get('/admin-only');

    expect(res.status).toBe(401);
  });

  it('uses the role in the database, not the one at sign-in', async () => {
    const user = await makeUser({ role: 'responder' });
    const cookie = sessionFor(user.id);
    expect((await request(app).get('/admin-only').set('Cookie', cookie)).status).toBe(403);

    await UserModel.updateOne({ _id: user._id }, { role: 'admin' });

    expect((await request(app).get('/admin-only').set('Cookie', cookie)).status).toBe(200);
  });
});
