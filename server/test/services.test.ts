import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ServiceModel } from '../src/modules/services/service.model.js';
import { loginAs, makeIncident, makeService } from './factories.js';
import { createTestApp } from './helpers.js';

const SERVICES = '/api/v1/services';

describe('services', () => {
  const app = createTestApp();

  describe('POST /services', () => {
    it('SVC-01: lets an admin add a service and stores its slug', async () => {
      const { agent, user } = await loginAs(app, 'admin');

      const res = await agent.post(SERVICES).send({
        name: '  Payments API ',
        tier: 'critical',
        description: 'Card and UPI payments',
        ownerTeam: 'Payments',
      });

      expect(res.status).toBe(201);
      expect(res.body.data).toEqual({
        id: expect.stringMatching(/^[a-f\d]{24}$/),
        name: 'Payments API',
        slug: 'payments-api',
        description: 'Card and UPI payments',
        tier: 'critical',
        ownerTeam: 'Payments',
        isArchived: false,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });

      const stored = await ServiceModel.findById(res.body.data.id);
      expect(stored?.slug).toBe('payments-api');
      expect(stored?.createdBy.toString()).toBe(user.id);
    });

    it('fills in an empty description and owner team when they are left out', async () => {
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.post(SERVICES).send({ name: 'Search API', tier: 'high' });

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ description: '', ownerTeam: '' });
    });

    it('SVC-02: refuses a responder with 403 and stores nothing', async () => {
      const { agent } = await loginAs(app, 'responder');

      const res = await agent.post(SERVICES).send({ name: 'Payments API', tier: 'critical' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(await ServiceModel.countDocuments()).toBe(0);
    });

    it('SVC-03: treats names that differ only in case and spacing as the same service', async () => {
      const { agent } = await loginAs(app, 'admin');
      await agent.post(SERVICES).send({ name: 'Payments API', tier: 'critical' }).expect(201);

      const res = await agent.post(SERVICES).send({ name: 'payments  api', tier: 'high' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'DUPLICATE',
        details: [{ path: 'name', message: 'A service with this name already exists' }],
      });
      expect(await ServiceModel.countDocuments()).toBe(1);
    });

    it('lets the unique index decide when two admins add the same name at once', async () => {
      const { agent } = await loginAs(app, 'admin');

      const results = await Promise.all([
        agent.post(SERVICES).send({ name: 'Payments API', tier: 'critical' }),
        agent.post(SERVICES).send({ name: 'PAYMENTS API', tier: 'critical' }),
      ]);

      expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
      expect(await ServiceModel.countDocuments()).toBe(1);
    });

    it('rejects bad input field by field', async () => {
      const { agent } = await loginAs(app, 'admin');

      const res = await agent
        .post(SERVICES)
        .send({ name: 'A', tier: 'gold', ownerTeam: 'x'.repeat(61), extra: true });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      const paths = res.body.error.details.map((detail: { path: string }) => detail.path);
      expect(paths).toEqual(expect.arrayContaining(['name', 'tier', 'ownerTeam']));
      expect(await ServiceModel.countDocuments()).toBe(0);
    });

    it('refuses fields the client may not set, even in an otherwise valid body', async () => {
      const { agent } = await loginAs(app, 'admin');

      const res = await agent
        .post(SERVICES)
        .send({ name: 'Search API', tier: 'high', isArchived: true });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { path: '', message: 'Unrecognized key: "isArchived"' },
      ]);
      expect(await ServiceModel.countDocuments()).toBe(0);
    });

    it('rejects a name with no letters or digits, since it would have no slug', async () => {
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.post(SERVICES).send({ name: '--- ...', tier: 'high' });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { path: 'name', message: 'Use at least one letter or number' },
      ]);
    });

    it('rejects a name made of invisible letters, and says which field is wrong (BUG-07)', async () => {
      const { agent } = await loginAs(app, 'admin');

      // U+3164 counts as a letter, but it is blank on screen and the slug drops it.
      const res = await agent.post(SERVICES).send({ name: '\u{3164}\u{3164}', tier: 'high' });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { path: 'name', message: 'Use at least one letter or number' },
      ]);
      expect(await ServiceModel.countDocuments()).toBe(0);
    });

    it('keeps names in scripts with vowel signs apart', async () => {
      const { agent } = await loginAs(app, 'admin');

      // Devanagari vowel signs are combining marks; the slug used to drop them, so these
      // two different names clashed with a false 409.
      const first = await agent.post(SERVICES).send({ name: 'भुगतान सेवा', tier: 'high' });
      const second = await agent.post(SERVICES).send({ name: 'भिगतान सेवा', tier: 'high' });

      expect([first.status, second.status]).toEqual([201, 201]);
      expect(first.body.data.slug).toBe('भुगतान-सेवा');
    });
  });

  describe('GET /services', () => {
    it('SVC-07: lists active services sorted by name and hides archived ones', async () => {
      await makeService({ name: 'Search API' });
      await makeService({ name: 'Auth Service' });
      await makeService({ name: 'Legacy Billing', isArchived: true });
      const { agent } = await loginAs(app, 'responder');

      const res = await agent.get(SERVICES);

      expect(res.status).toBe(200);
      expect(res.body.data.map((service: { name: string }) => service.name)).toEqual([
        'Auth Service',
        'Search API',
      ]);
    });

    it('includes archived services when asked', async () => {
      await makeService({ name: 'Search API' });
      await makeService({ name: 'Legacy Billing', isArchived: true });
      const { agent } = await loginAs(app, 'responder');

      const res = await agent.get(SERVICES).query({ includeArchived: 'true' });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
    });

    it('searches names case-insensitively and treats regex characters literally', async () => {
      await makeService({ name: 'Payments API' });
      await makeService({ name: 'Search API' });
      const { agent } = await loginAs(app, 'responder');

      const byText = await agent.get(SERVICES).query({ q: 'PAY' });
      const byRegex = await agent.get(SERVICES).query({ q: '.*' });

      expect(byText.body.data.map((service: { name: string }) => service.name)).toEqual([
        'Payments API',
      ]);
      expect(byRegex.status).toBe(200);
      expect(byRegex.body.data).toEqual([]);
    });

    it('searches for a NUL character without failing (BUG-03)', async () => {
      await makeService({ name: 'Payments API' });
      const { agent } = await loginAs(app, 'responder');

      // MongoDB refuses a regex whose source holds a raw NUL byte; that used to surface as a 500.
      const res = await agent.get(SERVICES).query({ q: 'pay\0' });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    it.each([
      ['line separator', '\u{2028}'],
      ['paragraph separator', '\u{2029}'],
    ])('searches for a %s without failing (BUG-06)', async (_name, character) => {
      await makeService({ name: `Payments${character}API` });
      await makeService({ name: 'Payments Gateway' });
      const { agent } = await loginAs(app, 'responder');

      const res = await agent.get(SERVICES).query({ q: `payments${character}a` });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });

    it('rejects unknown or malformed query parameters', async () => {
      const { agent } = await loginAs(app, 'responder');

      const unknown = await agent.get(SERVICES).query({ sort: 'name' });
      const notBoolean = await agent.get(SERVICES).query({ includeArchived: 'yes' });

      expect(unknown.status).toBe(400);
      expect(notBoolean.status).toBe(400);
      expect(notBoolean.body.error.details[0].path).toBe('includeArchived');
    });

    it('needs a session', async () => {
      const res = await request(app).get(SERVICES);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('GET /services/:id', () => {
    it('returns one service', async () => {
      const service = await makeService({ name: 'Payments API', tier: 'critical' });
      const { agent } = await loginAs(app, 'responder');

      const res = await agent.get(`${SERVICES}/${service.id}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: service.id,
        name: 'Payments API',
        tier: 'critical',
      });
    });

    it('SVC-04: answers 400 INVALID_ID for a malformed id and 404 for an unknown one', async () => {
      const { agent } = await loginAs(app, 'responder');

      const malformed = await agent.get(`${SERVICES}/not-an-id`);
      const unknown = await agent.get(`${SERVICES}/675a1c0e9b1e8a0012ab34cd`);

      expect(malformed.status).toBe(400);
      expect(malformed.body.error.code).toBe('INVALID_ID');
      expect(unknown.status).toBe(404);
      expect(unknown.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('PATCH /services/:id', () => {
    it('lets an admin rename and archive a service, updating the slug', async () => {
      const service = await makeService({ name: 'Payments API' });
      const { agent } = await loginAs(app, 'admin');

      const res = await agent
        .patch(`${SERVICES}/${service.id}`)
        .send({ name: 'Payments Gateway', isArchived: true });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        name: 'Payments Gateway',
        slug: 'payments-gateway',
        isArchived: true,
      });
      const stored = await ServiceModel.findById(service.id);
      expect(stored).toMatchObject({
        name: 'Payments Gateway',
        slug: 'payments-gateway',
        isArchived: true,
      });
    });

    it('rejects a rename onto another service name with 409 and changes nothing', async () => {
      await makeService({ name: 'Payments API' });
      const search = await makeService({ name: 'Search API' });
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.patch(`${SERVICES}/${search.id}`).send({ name: 'PAYMENTS api' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('DUPLICATE');
      expect((await ServiceModel.findById(search.id))?.name).toBe('Search API');
    });

    it('rejects an empty change', async () => {
      const service = await makeService();
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.patch(`${SERVICES}/${service.id}`).send({});

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('refuses a responder and leaves the service as it was', async () => {
      const service = await makeService({ name: 'Payments API' });
      const { agent } = await loginAs(app, 'responder');

      const res = await agent.patch(`${SERVICES}/${service.id}`).send({ isArchived: true });

      expect(res.status).toBe(403);
      expect((await ServiceModel.findById(service.id))?.isArchived).toBe(false);
    });

    it('answers 404 for an unknown service', async () => {
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.patch(`${SERVICES}/675a1c0e9b1e8a0012ab34cd`).send({ tier: 'high' });

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /services/:id', () => {
    it('SVC-05: deletes a service no incident uses', async () => {
      const service = await makeService();
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.delete(`${SERVICES}/${service.id}`);

      expect(res.status).toBe(204);
      expect(await ServiceModel.findById(service.id)).toBeNull();
    });

    it('SVC-06: refuses to delete a service an incident lists, and keeps it', async () => {
      const service = await makeService({ name: 'Payments API' });
      await makeIncident({ services: [service._id] });
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.delete(`${SERVICES}/${service.id}`);

      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'SERVICE_IN_USE',
        message: 'Incidents still list this service. Archive it instead.',
      });
      expect(await ServiceModel.findById(service.id)).not.toBeNull();
    });

    it('refuses a responder', async () => {
      const service = await makeService();
      const { agent } = await loginAs(app, 'responder');

      const res = await agent.delete(`${SERVICES}/${service.id}`);

      expect(res.status).toBe(403);
      expect(await ServiceModel.findById(service.id)).not.toBeNull();
    });

    it('answers 404 for an unknown service', async () => {
      const { agent } = await loginAs(app, 'admin');

      const res = await agent.delete(`${SERVICES}/675a1c0e9b1e8a0012ab34cd`);

      expect(res.status).toBe(404);
    });
  });
});
