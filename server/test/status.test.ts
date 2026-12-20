import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { loginAs, makeIncident, makeService } from './factories.js';
import { createTestApp } from './helpers.js';

const STATUS = '/api/v1/public/status';

describe('GET /public/status', () => {
  const app = createTestApp();
  const getStatus = async () => (await request(app).get(STATUS).expect(200)).body.data;

  it('STS-01: works without signing in', async () => {
    await makeService({ name: 'Payments API' });
    await makeService({ name: 'Auth Service' });
    await makeService({ name: 'Legacy Billing', isArchived: true });

    const res = await request(app).get(STATUS);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        overall: 'operational',
        services: [
          { name: 'Auth Service', status: 'operational' },
          { name: 'Payments API', status: 'operational' },
        ],
        activeIncidents: [],
        generatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      },
    });
  });

  it('STS-02: follows an incident from outage to resolved', async () => {
    const payments = await makeService({ name: 'Payments API' });
    const search = await makeService({ name: 'Search API' });
    const outage = await makeIncident({ severity: 'SEV2', services: [payments._id] });
    await makeIncident({ severity: 'SEV3', services: [payments._id] });
    await makeIncident({ severity: 'SEV4', services: [search._id] });
    const { agent } = await loginAs(app);

    const during = await getStatus();
    await agent
      .post(`/api/v1/incidents/${outage.id}/transitions`)
      .send({ expectedVersion: 0, to: 'resolved', message: 'Card payments work again.' })
      .expect(200);
    const after = await getStatus();

    expect(during.overall).toBe('partial_outage');
    expect(during.services).toEqual([
      { name: 'Payments API', status: 'partial_outage' },
      { name: 'Search API', status: 'operational' },
    ]);
    expect(during.activeIncidents).toHaveLength(2);
    // The SEV3 on the same service is still open.
    expect(after.overall).toBe('degraded_performance');
    expect(after.activeIncidents).toHaveLength(1);
  });

  it('STS-03: shows public updates only, and nothing internal', async () => {
    const payments = await makeService({ name: 'Payments API' });
    const incident = await makeIncident({
      title: 'Checkout API returning 502s',
      description: 'Internal: suspect the gateway vendor',
      severity: 'SEV2',
      services: [payments._id],
    });
    const { agent, user } = await loginAs(app);
    const act = (action: string, body?: object) =>
      agent.post(`/api/v1/incidents/${incident.id}/${action}`).send(body);
    await act('acknowledge').expect(200);
    await act('notes', { message: 'Secret: rotate the gateway key' }).expect(201);
    await act('transitions', {
      expectedVersion: 2,
      to: 'identified',
      message: 'Found the cause. A fix is on the way.',
    }).expect(200);

    const res = await request(app).get(STATUS);

    const [active] = res.body.data.activeIncidents;
    expect(active).toEqual({
      number: incident.number,
      title: 'Checkout API returning 502s',
      status: 'identified',
      impact: 'partial_outage',
      services: ['Payments API'],
      startedAt: incident.startedAt.toISOString(),
      updates: [
        {
          status: 'identified',
          message: 'Found the cause. A fix is on the way.',
          at: expect.any(String),
        },
      ],
    });
    for (const secret of [incident.id, payments.id, user.id, user.name, user.email, 'Secret']) {
      expect(res.text).not.toContain(secret);
    }
    expect(res.text).not.toContain('gateway vendor');
  });

  it('STS-04: never publishes a message written while the incident was SEV4 (BUG-09)', async () => {
    const payments = await makeService({ name: 'Payments API' });
    const incident = await makeIncident({ severity: 'SEV4', services: [payments._id] });
    const { agent } = await loginAs(app);
    // The dialog promises a SEV4's message is team-only, because a SEV4 is not on the page.
    await agent
      .post(`/api/v1/incidents/${incident.id}/transitions`)
      .send({ expectedVersion: 0, to: 'identified', message: 'Only the team should read this.' })
      .expect(200);
    // It turns out to be customer-facing after all, so from here the incident is on the page.
    await agent
      .patch(`/api/v1/incidents/${incident.id}`)
      .send({ expectedVersion: 1, severity: 'SEV2' })
      .expect(200);

    const res = await request(app).get(STATUS);

    const [active] = res.body.data.activeIncidents;
    expect(active).toMatchObject({ number: incident.number, impact: 'partial_outage' });
    // Raising the severity publishes the incident, never what was said while it was internal.
    expect(active.updates).toEqual([]);
    expect(res.text).not.toContain('Only the team should read this.');
  });
});
