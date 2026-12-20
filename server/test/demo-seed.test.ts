import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  clearDatabase,
  DEMO_DEV_PASSWORDS,
  DEMO_USERS,
  isDatabaseEmpty,
  seedDemoData,
} from '../scripts/demo-seed.js';
import { IncidentModel } from '../src/modules/incidents/incident.model.js';
import { ServiceModel } from '../src/modules/services/service.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { createTestApp } from './helpers.js';

const NOW = new Date('2026-12-13T09:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function seed() {
  return seedDemoData({
    adminPassword: DEMO_DEV_PASSWORDS.admin,
    responderPassword: DEMO_DEV_PASSWORDS.responder,
    bcryptRounds: 4,
    now: NOW,
  });
}

describe('demo seed', () => {
  it('creates the two demo accounts, and both can sign in', async () => {
    await seed();
    const app = createTestApp();

    for (const role of ['admin', 'responder'] as const) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: DEMO_USERS[role].email, password: DEMO_DEV_PASSWORDS[role] });
      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe(role);
    }
  });

  it('creates the six planned services', async () => {
    await seed();

    const services = await ServiceModel.find().sort({ slug: 1 });

    expect(services.map((service) => `${service.name}:${service.tier}`)).toEqual([
      'Auth Service:critical',
      'Data Pipeline:standard',
      'Notifications:standard',
      'Payments API:critical',
      'Search API:high',
      'Web Frontend:high',
    ]);
  });

  it('writes 40 incidents whose numbers, times and timelines are consistent', async () => {
    const summary = await seed();

    const incidents = await IncidentModel.find().sort({ number: 1 });
    // Each check lists the numbers of the incidents that break a rule, so a failure names them.
    const numbersWhere = (broken: (incident: (typeof incidents)[number]) => boolean) =>
      incidents.filter(broken).map((incident) => incident.number);
    const isAscending = (times: number[]) =>
      times.every((time, i) => time >= (times[i - 1] ?? time));

    expect(summary).toEqual({ users: 2, services: 6, incidents: 40, openIncidents: 2 });
    expect(incidents.map((incident) => incident.number)).toEqual(
      Array.from({ length: 40 }, (_, i) => i + 1),
    );
    expect(isAscending(incidents.map((incident) => incident.startedAt.getTime()))).toBe(true);
    expect(
      numbersWhere(
        ({ startedAt }) =>
          startedAt.getTime() > NOW.getTime() || startedAt.getTime() < NOW.getTime() - 45 * DAY_MS,
      ),
    ).toEqual([]);
    expect(numbersWhere(({ timeline }) => timeline[0]?.type !== 'declared')).toEqual([]);
    expect(
      numbersWhere(({ timeline }) => !isAscending(timeline.map((e) => e.at.getTime()))),
    ).toEqual([]);
    // Every write after the declaration bumps the version once.
    expect(numbersWhere(({ version, timeline }) => version !== timeline.length - 1)).toEqual([]);
    expect(
      numbersWhere(
        ({ startedAt, acknowledgedAt }) =>
          acknowledgedAt !== null && acknowledgedAt.getTime() <= startedAt.getTime(),
      ),
    ).toEqual([]);
    expect(
      numbersWhere(
        ({ status, acknowledgedAt, resolvedAt }) =>
          status === 'resolved' &&
          (acknowledgedAt === null ||
            resolvedAt === null ||
            resolvedAt.getTime() <= acknowledgedAt.getTime() ||
            resolvedAt.getTime() > NOW.getTime()),
      ),
    ).toEqual([]);
    expect(
      numbersWhere(({ status, resolvedAt }) => status !== 'resolved' && resolvedAt !== null),
    ).toEqual([]);
    expect(new Set(incidents.map((incident) => incident.severity))).toEqual(
      new Set(['SEV1', 'SEV2', 'SEV3', 'SEV4']),
    );
  });

  it('writes timelines that match the rules the API enforces', async () => {
    await seed();

    const incidents = await IncidentModel.find().sort({ number: 1 });
    const numbersWhere = (broken: (incident: (typeof incidents)[number]) => boolean) =>
      incidents.filter(broken).map((incident) => incident.number);

    // Only transition messages are public, and only on an incident the page shows: a note there
    // would be a leak, and so would a SEV4's message, which the team wrote for itself (BUG-09).
    // Written out by hand, so the test shares no logic with the code it checks.
    expect(
      numbersWhere(({ timeline, severity }) =>
        timeline.some(
          (e) =>
            (e.type === 'status_change' && severity !== 'SEV4') !== (e.visibility === 'public'),
        ),
      ),
    ).toEqual([]);
    expect(
      numbersWhere(({ timeline, acknowledgedAt }) => {
        const acknowledged = timeline.find((e) => e.type === 'acknowledged');
        return acknowledged?.at.getTime() !== acknowledgedAt?.getTime();
      }),
    ).toEqual([]);
    expect(
      numbersWhere(({ timeline, status, resolvedAt }) => {
        const moves = timeline.filter((e) => e.type === 'status_change');
        const last = moves.at(-1);
        const resolvedEntry = moves.find((e) => e.to === 'resolved');
        return (
          (last?.to ?? 'investigating') !== status ||
          resolvedEntry?.at.getTime() !== resolvedAt?.getTime()
        );
      }),
    ).toEqual([]);
  });

  it('spreads the history over the weeks the dashboard charts', async () => {
    await seed();

    const starts = (await IncidentModel.find()).map((incident) => incident.startedAt.getTime());
    const weeks = new Set(
      starts.map((start) => Math.floor((NOW.getTime() - start) / (7 * DAY_MS))),
    );

    expect(weeks.size).toBeGreaterThanOrEqual(5);
  });

  it('leaves a SEV2 outage open on Payments API and an unacknowledged SEV3 on Search API', async () => {
    await seed();
    const payments = await ServiceModel.findOne({ slug: 'payments-api' });
    const search = await ServiceModel.findOne({ slug: 'search-api' });

    const all = await IncidentModel.find().sort({ number: 1 });
    const open = all.filter((incident) => incident.status !== 'resolved');

    expect(open).toHaveLength(2);
    expect(open[0]).toMatchObject({ severity: 'SEV2', status: 'identified' });
    expect(open[0]?.services.map(String)).toEqual([payments?.id]);
    expect(open[1]).toMatchObject({
      severity: 'SEV3',
      status: 'investigating',
      acknowledgedAt: null,
    });
    expect(open[1]?.services.map(String)).toEqual([search?.id]);
  });

  it('serves the seeded outage through the API as the demo responder', async () => {
    await seed();
    const outage = await IncidentModel.findOne({ severity: 'SEV2', status: 'identified' });
    const agent = request.agent(createTestApp());
    await agent
      .post('/api/v1/auth/login')
      .send({ email: DEMO_USERS.responder.email, password: DEMO_DEV_PASSWORDS.responder })
      .expect(200);

    const res = await agent.get(`/api/v1/incidents/${outage?.id}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      number: 39,
      title: 'Checkout API returning 502s',
      status: 'identified',
      services: [{ name: 'Payments API', tier: 'critical', isArchived: false }],
      commander: { name: DEMO_USERS.responder.name },
      createdBy: { name: DEMO_USERS.responder.name },
      resolvedAt: null,
      version: 3,
    });
    expect(
      res.body.data.timeline.map((entry: { type: string; visibility: string }) => entry.type),
    ).toEqual(['declared', 'acknowledged', 'status_change', 'note']);
  });

  it('produces the same incidents on every run', async () => {
    await seed();
    const first = await IncidentModel.find().sort({ number: 1 }).lean();
    await clearDatabase();
    await seed();
    const second = await IncidentModel.find().sort({ number: 1 }).lean();

    const shape = (incident: (typeof first)[number]) => [
      incident.title,
      incident.severity,
      incident.status,
      incident.startedAt.getTime(),
      incident.timeline.length,
    ];
    expect(second.map(shape)).toEqual(first.map(shape));
  });

  it('reports whether the database is empty, and clears what it wrote', async () => {
    expect(await isDatabaseEmpty()).toBe(true);
    await seed();
    expect(await isDatabaseEmpty()).toBe(false);

    await clearDatabase();

    expect(await isDatabaseEmpty()).toBe(true);
    expect(await UserModel.countDocuments()).toBe(0);
  });
});
