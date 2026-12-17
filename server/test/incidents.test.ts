import { Types } from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { IncidentModel } from '../src/modules/incidents/incident.model.js';
import { loginAs, makeIncident, makeService, makeUser } from './factories.js';
import { createTestApp } from './helpers.js';

const INCIDENTS = '/api/v1/incidents';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('incidents', () => {
  const app = createTestApp();

  describe('POST /incidents', () => {
    it('INC-01: declares an incident as investigating and numbers incidents 1, 2, ...', async () => {
      const { agent, user } = await loginAs(app, 'responder');
      const service = await makeService({ name: 'Payments API', tier: 'critical' });
      const before = Date.now();

      const res = await agent.post(INCIDENTS).send({
        title: 'Checkout API returning 502s',
        severity: 'SEV2',
        services: [service.id],
        description: 'Spike after the 14:05 deploy',
      });

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        number: 1,
        title: 'Checkout API returning 502s',
        description: 'Spike after the 14:05 deploy',
        severity: 'SEV2',
        status: 'investigating',
        services: [{ id: service.id, name: 'Payments API', tier: 'critical', isArchived: false }],
        commander: null,
        createdBy: { id: user.id, name: user.name },
        acknowledgedAt: null,
        resolvedAt: null,
        reopenCount: 0,
        version: 0,
      });
      expect(res.body.data.timeline).toEqual([
        {
          id: expect.stringMatching(/^[a-f\d]{24}$/),
          type: 'declared',
          visibility: 'internal',
          authorId: user.id,
          authorName: user.name,
          at: expect.any(String),
        },
      ]);

      const stored = await IncidentModel.findById(res.body.data.id);
      expect(stored).toMatchObject({ number: 1, status: 'investigating', version: 0 });
      expect(stored?.createdBy.toString()).toBe(user.id);
      expect(stored?.services.map(String)).toEqual([service.id]);
      expect(stored?.startedAt.getTime()).toBeGreaterThanOrEqual(before);
      expect(stored?.timeline).toHaveLength(1);

      const second = await agent
        .post(INCIDENTS)
        .send({ title: 'Search is slow again', severity: 'SEV3', services: [service.id] });
      expect(second.body.data.number).toBe(2);
    });

    it('keeps a back-dated start time', async () => {
      const { agent } = await loginAs(app);
      const service = await makeService();
      const startedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

      const res = await agent.post(INCIDENTS).send({
        title: 'Checkout API returning 502s',
        severity: 'SEV2',
        services: [service.id],
        startedAt,
      });

      expect(res.status).toBe(201);
      expect(res.body.data.startedAt).toBe(startedAt);
      expect((await IncidentModel.findById(res.body.data.id))?.startedAt.toISOString()).toBe(
        startedAt,
      );
    });

    it('INC-02: rejects unknown or archived services with 400 INVALID_SERVICE and stores nothing', async () => {
      const { agent } = await loginAs(app);
      const active = await makeService({ name: 'Payments API' });
      const archived = await makeService({ name: 'Legacy Billing', isArchived: true });

      const res = await agent.post(INCIDENTS).send({
        title: 'Checkout API returning 502s',
        severity: 'SEV2',
        services: [active.id, archived.id, '675a1c0e9b1e8a0012ab34cd'],
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatchObject({
        code: 'INVALID_SERVICE',
        details: [
          { path: 'services.1', message: 'Unknown or archived service' },
          { path: 'services.2', message: 'Unknown or archived service' },
        ],
      });
      expect(await IncidentModel.countDocuments()).toBe(0);

      // A rejected declaration doesn't use up a number.
      const next = await agent
        .post(INCIDENTS)
        .send({ title: 'Checkout API returning 502s', severity: 'SEV2', services: [active.id] });
      expect(next.body.data.number).toBe(1);
    });

    it('INC-03: rejects a start time in the future or more than 30 days ago', async () => {
      const { agent } = await loginAs(app);
      const service = await makeService();
      const declare = (startedAt: Date) =>
        agent.post(INCIDENTS).send({
          title: 'Checkout API returning 502s',
          severity: 'SEV2',
          services: [service.id],
          startedAt: startedAt.toISOString(),
        });

      // Close to both limits (1 minute ahead, 30 days back), so a looser limit would fail here.
      const future = await declare(new Date(Date.now() + 90 * 1000));
      const tooOld = await declare(new Date(Date.now() - 30 * DAY_MS - 60 * 1000));
      const withinSkew = await declare(new Date(Date.now() + 30 * 1000));
      const oldButAllowed = await declare(new Date(Date.now() - 30 * DAY_MS + 60 * 1000));

      expect(future.status).toBe(400);
      expect(future.body.error.details).toEqual([
        { path: 'startedAt', message: 'The start time cannot be in the future' },
      ]);
      expect(tooOld.status).toBe(400);
      expect(tooOld.body.error.details).toEqual([
        { path: 'startedAt', message: 'The start time can be at most 30 days ago' },
      ]);
      expect(withinSkew.status).toBe(201);
      expect(oldButAllowed.status).toBe(201);
      expect(await IncidentModel.countDocuments()).toBe(2);
    });

    it('stores a start time inside the clock-skew allowance as now, never in the future', async () => {
      const { agent } = await loginAs(app);
      const service = await makeService();
      const aheadOfServer = new Date(Date.now() + 30 * 1000);

      const res = await agent.post(INCIDENTS).send({
        title: 'Checkout API returning 502s',
        severity: 'SEV2',
        services: [service.id],
        startedAt: aheadOfServer.toISOString(),
      });

      expect(res.status).toBe(201);
      const stored = await IncidentModel.findById(res.body.data.id).orFail();
      // The browser clock ran ahead; the incident can't start after it was declared.
      expect(stored.startedAt).toEqual(stored.timeline[0]?.at);
      expect(stored.startedAt.getTime()).toBeLessThan(aheadOfServer.getTime());
    });

    it('rejects a missing, repeated or too long list of services', async () => {
      const { agent } = await loginAs(app);
      const service = await makeService();
      const declare = (services: unknown) =>
        agent
          .post(INCIDENTS)
          .send({ title: 'Checkout API returning 502s', severity: 'SEV2', services });

      const none = await declare([]);
      const repeated = await declare([service.id, service.id.toUpperCase()]);
      // Distinct ids, so only the cap of 10 can reject this.
      const tooMany = await declare(
        Array.from({ length: 11 }, () => new Types.ObjectId().toHexString()),
      );
      const notIds = await declare(['payments']);

      for (const res of [none, repeated, tooMany, notIds]) {
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      expect(tooMany.body.error.details).toEqual([
        { path: 'services', message: 'Choose at most 10 services' },
      ]);
      expect(await IncidentModel.countDocuments()).toBe(0);
    });

    it('refuses fields the client may not set, even in an otherwise valid body', async () => {
      const { agent } = await loginAs(app);
      const service = await makeService();

      const res = await agent.post(INCIDENTS).send({
        title: 'Checkout API returning 502s',
        severity: 'SEV2',
        services: [service.id],
        status: 'resolved',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ path: '', message: 'Unrecognized key: "status"' }]);
      expect(await IncidentModel.countDocuments()).toBe(0);
    });

    it('rejects bad input field by field', async () => {
      const { agent } = await loginAs(app);

      const res = await agent
        .post(INCIDENTS)
        .send({ title: 'Down', severity: 'SEV5', services: 'all', status: 'resolved' });

      expect(res.status).toBe(400);
      const paths = res.body.error.details.map((detail: { path: string }) => detail.path);
      expect(paths).toEqual(expect.arrayContaining(['title', 'severity', 'services']));
      expect(await IncidentModel.countDocuments()).toBe(0);
    });

    it('needs a session', async () => {
      const res = await request(app).post(INCIDENTS).send({});

      expect(res.status).toBe(401);
    });
  });

  describe('GET /incidents/:id', () => {
    it('INC-07: returns the incident with its services and people filled in, and nothing private', async () => {
      const commander = await makeUser({ name: 'Asha Rao' });
      const service = await makeService({ name: 'Payments API', tier: 'critical' });
      const incident = await makeIncident({ services: [service._id], commander: commander._id });
      const { agent } = await loginAs(app);

      const res = await agent.get(`${INCIDENTS}/${incident.id}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: incident.id,
        number: incident.number,
        services: [{ id: service.id, name: 'Payments API', tier: 'critical', isArchived: false }],
        commander: { id: commander.id, name: 'Asha Rao' },
      });
      const body = JSON.stringify(res.body);
      expect(body).not.toContain('passwordHash');
      expect(body).not.toContain(commander.email);
    });

    it('answers 404 for an unknown id and 400 INVALID_ID for a malformed one', async () => {
      const { agent } = await loginAs(app);

      const unknown = await agent.get(`${INCIDENTS}/675a1c0e9b1e8a0012ab34cd`);
      const malformed = await agent.get(`${INCIDENTS}/INC-7`);

      expect(unknown.status).toBe(404);
      expect(unknown.body.error.code).toBe('NOT_FOUND');
      expect(malformed.status).toBe(400);
      expect(malformed.body.error.code).toBe('INVALID_ID');
    });
  });
});
