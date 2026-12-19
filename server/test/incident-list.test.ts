import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { IncidentModel, type Incident } from '../src/modules/incidents/incident.model.js';
import { incidentPageQuery } from '../src/modules/incidents/incidents.service.js';
import { loginAs, makeIncident, makeService, makeUser } from './factories.js';
import { createTestApp } from './helpers.js';

const INCIDENTS = '/api/v1/incidents';
const MINUTE_MS = 60 * 1000;
/** A fixed moment to measure start times from, so no order depends on how fast seeding ran. */
const STARTED_AT = new Date('2026-12-13T09:00:00.000Z');
const LINE_SEPARATOR = '\u{2028}';

const minutesBefore = (minutes: number) => new Date(STARTED_AT.getTime() - minutes * MINUTE_MS);

/** The incident numbers a page answered with, in the order it answered them. */
const numbersIn = (res: { body: { data: { number: number }[] } }) =>
  res.body.data.map((incident) => incident.number);

/** The incident ids a page answered with, in the order it answered them. */
const idsIn = (res: { body: { data: { id: string }[] } }) =>
  res.body.data.map((incident) => incident.id);

/**
 * One service and one user behind every incident a test seeds: makeIncident() otherwise adds a
 * service, and an admin to own it, for each incident, so 25 incidents would mean 75 documents.
 *
 * `declare(n)` gives incident number `n` a start time `n` minutes before STARTED_AT, so the
 * default newest-first page answers 1, 2, 3, ... and an assertion reads the way the seed does.
 */
async function seedList() {
  const user = await makeUser({ name: 'Asha Rao' });
  const service = await makeService({
    name: 'Payments API',
    tier: 'critical',
    createdBy: user._id,
  });

  const declare = (number: number, overrides: Partial<Incident> = {}) =>
    makeIncident({
      number,
      services: [service._id],
      createdBy: user._id,
      startedAt: minutesBefore(number),
      ...overrides,
    });

  /** Incidents 1..count, newest first. */
  const declareMany = async (count: number) => {
    for (let number = 1; number <= count; number += 1) {
      await declare(number);
    }
  };

  return { user, service, declare, declareMany };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Every value of `key` anywhere in a query plan, arrays included — MongoDB nests the classic
 * plan under `queryPlan` when the slot-based engine runs the query, so the depth is not fixed.
 */
function valuesOf(node: unknown, key: string): string[] {
  if (!isRecord(node)) {
    return [];
  }
  return Object.entries(node).flatMap(([name, value]) =>
    name === key && typeof value === 'string' ? [value] : valuesOf(value, key),
  );
}

/** A counter from executionStats, or NaN when the server didn't report it (which fails). */
function numberAt(node: unknown, key: string): number {
  const value = isRecord(node) ? node[key] : undefined;
  return typeof value === 'number' ? value : Number.NaN;
}

/** One seed, four orders: the start times are deliberately out of step with the numbers. */
const SORT_SEED = [
  { number: 1, minutesAgo: 60 },
  { number: 2, minutesAgo: 180 },
  { number: 3, minutesAgo: 30 },
  { number: 4, minutesAgo: 120 },
];

const SORT_CASES: [sort: string, numbers: number[]][] = [
  ['-startedAt', [3, 1, 4, 2]],
  ['startedAt', [2, 4, 1, 3]],
  ['number', [1, 2, 3, 4]],
  ['-number', [4, 3, 2, 1]],
];

/** One bad parameter each, and the field its detail must name. */
const REJECTIONS: [label: string, query: Record<string, string>, path: string][] = [
  ['an unknown status', { status: 'closed' }, 'status.0'],
  ['an unknown severity', { severity: 'SEV9' }, 'severity.0'],
  ['a malformed service id', { service: 'not-an-id' }, 'service'],
  ['a page below 1', { page: '0' }, 'page'],
  ['a page size above the maximum', { limit: '101' }, 'limit'],
  ['a page size that is not a number', { limit: 'abc' }, 'limit'],
  ['an unknown sort', { sort: 'title' }, 'sort'],
];

describe('incident list', () => {
  const app = createTestApp();

  describe('GET /incidents', () => {
    it('INC-17: returns the newest page first, with the list envelope and no timeline on an item', async () => {
      const { user, service, declare } = await seedList();
      const commander = await makeUser({ name: 'Priya Nair' });
      // Declared out of order, so the answer can only come from startedAt, not from insertion order.
      const middle = await declare(2, { title: 'Search is slow again' });
      const newest = await declare(1, {
        title: 'Checkout API returning 502s',
        commander: commander._id,
      });
      const oldest = await declare(3, { title: 'Logins are failing' });
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS);

      expect(res.status).toBe(200);
      expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });
      expect(idsIn(res)).toEqual([newest.id, middle.id, oldest.id]);
      expect(res.body.data[0]).toMatchObject({
        id: newest.id,
        number: 1,
        title: 'Checkout API returning 502s',
        description: '',
        severity: 'SEV3',
        status: 'investigating',
        services: [{ id: service.id, name: 'Payments API', tier: 'critical', isArchived: false }],
        commander: { id: commander.id, name: 'Priya Nair' },
        createdBy: { id: user.id, name: 'Asha Rao' },
        startedAt: minutesBefore(1).toISOString(),
        acknowledgedAt: null,
        resolvedAt: null,
        reopenCount: 0,
        version: 0,
      });
      // The list leaves the timeline out to keep pages small; the detail page has it.
      expect(res.body.data[0]).not.toHaveProperty('timeline');
      // The list runs its own populate(), so check nothing private rides along with it.
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|@example\.com/);
    });

    it('INC-18: filters by one status, and by several at once', async () => {
      const { declare } = await seedList();
      await declare(1, { status: 'investigating' });
      await declare(2, { status: 'identified' });
      await declare(3, { status: 'monitoring' });
      await declare(4, { status: 'resolved', resolvedAt: STARTED_AT });
      const { agent } = await loginAs(app);

      const one = await agent.get(INCIDENTS).query({ status: 'identified' });
      const several = await agent.get(INCIDENTS).query({ status: 'investigating,identified' });

      expect(one.status).toBe(200);
      expect(numbersIn(one)).toEqual([2]);
      expect(one.body.meta.total).toBe(1);
      expect(several.status).toBe(200);
      expect(numbersIn(several)).toEqual([1, 2]);
      expect(several.body.meta.total).toBe(2);
    });

    it('filters by severity', async () => {
      const { declare } = await seedList();
      await declare(1, { severity: 'SEV1' });
      await declare(2, { severity: 'SEV2' });
      await declare(3, { severity: 'SEV3' });
      await declare(4, { severity: 'SEV4' });
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS).query({ severity: 'SEV1,SEV2' });

      expect(res.status).toBe(200);
      expect(numbersIn(res)).toEqual([1, 2]);
      expect(res.body.meta.total).toBe(2);
    });

    it('filters by service, returning every incident that lists it', async () => {
      const { user, service, declare } = await seedList();
      const search = await makeService({ name: 'Search API', createdBy: user._id });
      await declare(1);
      await declare(2, { services: [search._id] });
      await declare(3, { services: [service._id, search._id] });
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS).query({ service: service.id });

      expect(res.status).toBe(200);
      expect(numbersIn(res)).toEqual([1, 3]);
      expect(res.body.meta.total).toBe(2);
    });

    it('combines two filters', async () => {
      const { declare } = await seedList();
      await declare(1, { status: 'investigating', severity: 'SEV1' });
      await declare(2, { status: 'investigating', severity: 'SEV3' });
      await declare(3, { status: 'resolved', severity: 'SEV1' });
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS).query({ status: 'investigating', severity: 'SEV1' });

      expect(res.status).toBe(200);
      expect(numbersIn(res)).toEqual([1]);
      expect(res.body.meta.total).toBe(1);
    });

    it('INC-19: finds exactly incident 42, written INC-42, inc42 or the padded INC-0042', async () => {
      const { declare } = await seedList();
      await declare(41);
      const target = await declare(42);
      // A longer number starting with 42, so a prefix match would show up here.
      await declare(420);
      const { agent } = await loginAs(app);

      const dashed = await agent.get(INCIDENTS).query({ q: 'INC-42' });
      const bare = await agent.get(INCIDENTS).query({ q: 'inc42' });
      const padded = await agent.get(INCIDENTS).query({ q: 'INC-0042' });

      for (const res of [dashed, bare, padded]) {
        expect(res.status).toBe(200);
        expect(idsIn(res)).toEqual([target.id]);
        expect(res.body.meta.total).toBe(1);
      }
    });

    it('searches titles case-insensitively and treats regex characters literally', async () => {
      const { declare } = await seedList();
      await declare(1, { title: 'Checkout API returning 502s' });
      await declare(2, { title: 'Search is slow again' });
      const { agent } = await loginAs(app);

      const byText = await agent.get(INCIDENTS).query({ q: 'CHECKOUT api' });
      const byRegex = await agent.get(INCIDENTS).query({ q: '.*' });

      expect(byText.status).toBe(200);
      expect(numbersIn(byText)).toEqual([1]);
      expect(byRegex.status).toBe(200);
      expect(byRegex.body.data).toEqual([]);
      expect(byRegex.body.meta).toMatchObject({ total: 0, totalPages: 0 });
    });

    it('searches for a NUL character without failing (BUG-03)', async () => {
      const { declare } = await seedList();
      await declare(1, { title: 'Checkout API returning 502s' });
      const { agent } = await loginAs(app);

      // MongoDB refuses a regex whose source holds a raw NUL byte; that used to surface as a 500.
      const res = await agent.get(INCIDENTS).query({ q: 'checkout\0' });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    it('searches for a line separator without failing (BUG-06)', async () => {
      const { declare } = await seedList();
      await declare(1, { title: `Checkout${LINE_SEPARATOR}API is down` });
      await declare(2, { title: 'Checkout is fine' });
      const { agent } = await loginAs(app);

      // A line separator inside a RegExp becomes a unicode escape MongoDB's engine refuses to
      // run; containsText() sends the pattern as a plain string, so this stays a 200.
      const res = await agent.get(INCIDENTS).query({ q: `checkout${LINE_SEPARATOR}api` });

      expect(res.status).toBe(200);
      expect(numbersIn(res)).toEqual([1]);
    });

    it('INC-20: sorts by severity with SEV1 first, and by -severity with SEV4 first', async () => {
      const { declare } = await seedList();
      await declare(1, { severity: 'SEV2' });
      await declare(2, { severity: 'SEV3' });
      await declare(3, { severity: 'SEV1' });
      await declare(4, { severity: 'SEV4' });
      const { agent } = await loginAs(app);

      const worstFirst = await agent.get(INCIDENTS).query({ sort: 'severity' });
      const leastFirst = await agent.get(INCIDENTS).query({ sort: '-severity' });

      expect(worstFirst.status).toBe(200);
      expect(
        worstFirst.body.data.map((incident: { severity: string }) => incident.severity),
      ).toEqual(['SEV1', 'SEV2', 'SEV3', 'SEV4']);
      expect(leastFirst.status).toBe(200);
      expect(
        leastFirst.body.data.map((incident: { severity: string }) => incident.severity),
      ).toEqual(['SEV4', 'SEV3', 'SEV2', 'SEV1']);
    });

    it.each(SORT_CASES)('sorts by %s', async (sort, numbers) => {
      const { declare } = await seedList();
      for (const { number, minutesAgo } of SORT_SEED) {
        await declare(number, { startedAt: minutesBefore(minutesAgo) });
      }
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS).query({ sort });

      expect(res.status).toBe(200);
      expect(numbersIn(res)).toEqual(numbers);
    });

    it('breaks a tie in the chosen sort by -number', async () => {
      const { declare } = await seedList();
      const sameMoment = { startedAt: STARTED_AT };
      await declare(1, sameMoment);
      await declare(2, sameMoment);
      await declare(3, sameMoment);
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS);

      expect(res.status).toBe(200);
      expect(numbersIn(res)).toEqual([3, 2, 1]);
    });

    it('INC-21: pages a long list without repeating or losing an incident', async () => {
      const { declareMany } = await seedList();
      await declareMany(25);
      const { agent } = await loginAs(app);

      const first = await agent.get(INCIDENTS).query({ page: 1, limit: 10 });
      const second = await agent.get(INCIDENTS).query({ page: 2, limit: 10 });
      const third = await agent.get(INCIDENTS).query({ page: 3, limit: 10 });

      expect([first.status, second.status, third.status]).toEqual([200, 200, 200]);
      expect(first.body.data).toHaveLength(10);
      expect(second.body.data).toHaveLength(10);
      expect(third.body.data).toHaveLength(5);
      expect(first.body.meta).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3 });
      expect(third.body.meta).toEqual({ page: 3, limit: 10, total: 25, totalPages: 3 });

      const ids = [...idsIn(first), ...idsIn(second), ...idsIn(third)];
      expect(new Set(ids).size).toBe(25);
      expect(await IncidentModel.countDocuments()).toBe(25);
    });

    it('answers a page past the end with an empty list and the real total', async () => {
      const { declareMany } = await seedList();
      await declareMany(25);
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS).query({ page: 99, limit: 10 });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta).toEqual({ page: 99, limit: 10, total: 25, totalPages: 3 });
    });

    it('answers an empty list with no pages at all', async () => {
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
      expect(await IncidentModel.countDocuments()).toBe(0);
    });

    it.each(REJECTIONS)(
      'INC-22: rejects %s with 400 VALIDATION_ERROR naming the field',
      async (_label, query, path) => {
        const { agent } = await loginAs(app);

        const res = await agent.get(INCIDENTS).query(query);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(res.body.error.details[0].path).toBe(path);
      },
    );

    it('refuses an unknown query parameter', async () => {
      const { agent } = await loginAs(app);

      const res = await agent.get(INCIDENTS).query({ foo: 'bar' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      // A strict object faults the whole query, not one field, so the key is in the message.
      expect(res.body.error.details[0].message).toContain('foo');
    });

    it('needs a session', async () => {
      const res = await request(app).get(INCIDENTS);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('the default page and its index', () => {
    it('INC-23: reads one page through the index, never the whole collection', async () => {
      const { declareMany } = await seedList();
      await declareMany(25);

      // The query the endpoint runs, not a copy of it: incidentPageQuery is what listIncidents
      // executes. Mongoose types explain() as the query itself, so the plan arrives as unknown.
      const plan: unknown = await incidentPageQuery({
        page: 1,
        limit: 10,
        sort: '-startedAt',
      }).explain('executionStats');

      // Only the winning plan: a rejected plan may legitimately be a COLLSCAN.
      const winningPlan =
        isRecord(plan) && isRecord(plan.queryPlanner) ? plan.queryPlanner.winningPlan : undefined;
      const stats = isRecord(plan) ? plan.executionStats : undefined;

      // { startedAt: -1, number: -1 } covers both keys of the default sort, so the server walks
      // the index in order. Without number in the index this plan holds a blocking SORT.
      expect(valuesOf(winningPlan, 'stage')).toContain('IXSCAN');
      expect(valuesOf(winningPlan, 'stage')).not.toContain('COLLSCAN');
      expect(valuesOf(winningPlan, 'stage')).not.toContain('SORT');
      expect([...new Set(valuesOf(winningPlan, 'indexName'))]).toEqual(['startedAt_-1_number_-1']);

      // One page read, out of 25 incidents stored: the skip/limit is served by the index walk.
      expect(numberAt(stats, 'nReturned')).toBe(10);
      expect(numberAt(stats, 'totalKeysExamined')).toBe(10);
      expect(numberAt(stats, 'totalDocsExamined')).toBe(10);
      expect(await IncidentModel.countDocuments()).toBe(25);
    });
  });
});
