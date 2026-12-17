import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { IncidentModel } from '../src/modules/incidents/incident.model.js';
import { loginAs, makeIncident, makeUser } from './factories.js';
import { createTestApp } from './helpers.js';

const UNKNOWN_ID = '675a1c0e9b1e8a0012ab34cd';
const EARLIER = new Date('2026-12-13T09:30:00.000Z');

const urlFor = (id: string, action = '') => `/api/v1/incidents/${id}${action}`;

/** The incident exactly as stored, to compare before and after a refused write. */
const stored = (id: string) => IncidentModel.findById(id).orFail().lean();

describe('incident actions', () => {
  const app = createTestApp();

  describe('POST /incidents/:id/transitions', () => {
    it('INC-08: moves the incident, records who and why, and bumps the version', async () => {
      const incident = await makeIncident();
      const { agent, user } = await loginAs(app);

      const res = await agent
        .post(urlFor(incident.id, '/transitions'))
        .send({ expectedVersion: 0, to: 'identified', message: '  A bad deploy.  ' });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'identified', version: 1, resolvedAt: null });
      const saved = await stored(incident.id);
      expect(saved).toMatchObject({ status: 'identified', version: 1, acknowledgedAt: null });
      expect(saved.timeline).toHaveLength(2);
      expect(saved.timeline[1]).toMatchObject({
        type: 'status_change',
        from: 'investigating',
        to: 'identified',
        message: 'A bad deploy.',
        visibility: 'public',
        authorName: user.name,
      });
      expect(saved.timeline[1]?.author.toString()).toBe(user.id);
    });

    it('INC-08: resolving sets resolvedAt, and acknowledgedAt when nobody had responded', async () => {
      const incident = await makeIncident();
      const { agent } = await loginAs(app);
      const before = Date.now();

      const res = await agent
        .post(urlFor(incident.id, '/transitions'))
        .send({ expectedVersion: 0, to: 'resolved', message: 'False alarm.' });

      expect(res.status).toBe(200);
      const saved = await stored(incident.id);
      expect(saved.status).toBe('resolved');
      expect(saved.resolvedAt?.getTime()).toBeGreaterThanOrEqual(before);
      expect(saved.acknowledgedAt).toEqual(saved.resolvedAt);
      expect(res.body.data.resolvedAt).toBe(saved.resolvedAt?.toISOString());
    });

    it('INC-09: refuses a move the lifecycle does not allow and changes nothing', async () => {
      const incident = await makeIncident({ status: 'resolved', resolvedAt: EARLIER });
      const { agent } = await loginAs(app);
      const before = await stored(incident.id);

      const res = await agent
        .post(urlFor(incident.id, '/transitions'))
        .send({ expectedVersion: 0, to: 'monitoring', message: 'Keeping an eye on it.' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INVALID_TRANSITION');
      expect(await stored(incident.id)).toEqual(before);
    });

    it('INC-10: refuses a stale version and changes nothing', async () => {
      const incident = await makeIncident({ version: 4 });
      const { agent } = await loginAs(app);
      const before = await stored(incident.id);

      const res = await agent
        .post(urlFor(incident.id, '/transitions'))
        .send({ expectedVersion: 3, to: 'identified', message: 'Found it.' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'VERSION_CONFLICT',
        details: [{ path: 'version', message: 'expected 3, current 4' }],
      });
      expect(await stored(incident.id)).toEqual(before);
    });

    it('reports a stale version even when the move itself is no longer allowed', async () => {
      // A teammate already made the same move. "It changed" explains that; "you can't" would not.
      const incident = await makeIncident({ status: 'identified', version: 1 });
      const { agent } = await loginAs(app);

      const res = await agent
        .post(urlFor(incident.id, '/transitions'))
        .send({ expectedVersion: 0, to: 'identified', message: 'Found it.' });

      expect(res.body.error.code).toBe('VERSION_CONFLICT');
    });

    it('INC-11: of two moves sent at once with the same version, exactly one wins', async () => {
      const first = await loginAs(app);
      const second = await loginAs(app);

      // Several rounds, because a race can pass once by luck.
      for (let round = 0; round < 10; round += 1) {
        const incident = await makeIncident();
        const send = (agent: typeof first.agent, to: string) =>
          agent
            .post(urlFor(incident.id, '/transitions'))
            .send({ expectedVersion: 0, to, message: `Moving to ${to}.` });

        const results = await Promise.all([
          send(first.agent, 'identified'),
          send(second.agent, 'monitoring'),
        ]);

        expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
        const winner = results.find((res) => res.status === 200);
        const loser = results.find((res) => res.status === 409);
        expect(loser?.body.error.code).toBe('VERSION_CONFLICT');
        const saved = await stored(incident.id);
        expect(saved.version).toBe(1);
        expect(saved.status).toBe(winner?.body.data.status);
        expect(saved.timeline.map((entry) => entry.type)).toEqual(['declared', 'status_change']);
      }
    });

    it('INC-13: reopening clears resolvedAt, counts the reopen and keeps the first response', async () => {
      const incident = await makeIncident({
        status: 'resolved',
        acknowledgedAt: EARLIER,
        resolvedAt: EARLIER,
      });
      const { agent } = await loginAs(app);

      const res = await agent
        .post(urlFor(incident.id, '/transitions'))
        .send({ expectedVersion: 0, to: 'investigating', message: 'The errors are back.' });

      expect(res.status).toBe(200);
      const saved = await stored(incident.id);
      expect(saved).toMatchObject({
        status: 'investigating',
        resolvedAt: null,
        acknowledgedAt: EARLIER,
        reopenCount: 1,
        version: 1,
      });
      expect(saved.timeline.at(-1)).toMatchObject({ type: 'reopened', visibility: 'public' });
    });

    it('rejects a missing version, an unknown status and a message that is too short', async () => {
      const incident = await makeIncident();
      const { agent } = await loginAs(app);

      const res = await agent
        .post(urlFor(incident.id, '/transitions'))
        .send({ to: 'closed', message: ' ok ' });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { path: 'expectedVersion', message: 'Send the version of the incident you last saw' },
        { path: 'to', message: 'Choose investigating, identified, monitoring or resolved' },
        { path: 'message', message: 'Use at least 3 characters' },
      ]);
      expect((await stored(incident.id)).version).toBe(0);
    });
  });

  describe('POST /incidents/:id/acknowledge', () => {
    it('INC-12: the first one records the response and the commander; a repeat changes nothing', async () => {
      const incident = await makeIncident();
      const first = await loginAs(app);
      const second = await loginAs(app);

      const res = await first.agent.post(urlFor(incident.id, '/acknowledge'));
      const afterFirst = await stored(incident.id);
      const repeat = await second.agent.post(urlFor(incident.id, '/acknowledge'));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        acknowledgedAt: expect.any(String),
        commander: { id: first.user.id, name: first.user.name },
        version: 1,
      });
      expect(afterFirst.timeline.at(-1)).toMatchObject({
        type: 'acknowledged',
        visibility: 'internal',
        authorName: first.user.name,
      });
      expect(repeat.status).toBe(200);
      expect(repeat.body.data.commander.id).toBe(first.user.id);
      expect(await stored(incident.id)).toEqual(afterFirst);
    });

    it('two people pressing at once leave one commander and one entry', async () => {
      const first = await loginAs(app);
      const second = await loginAs(app);

      for (let round = 0; round < 10; round += 1) {
        const incident = await makeIncident();

        const results = await Promise.all(
          [first, second].map(({ agent }) => agent.post(urlFor(incident.id, '/acknowledge'))),
        );

        expect(results.map((res) => res.status)).toEqual([200, 200]);
        const saved = await stored(incident.id);
        expect(saved.version).toBe(1);
        expect(saved.timeline.map((entry) => entry.type)).toEqual(['declared', 'acknowledged']);
        expect(saved.commander?.toString()).toBe(saved.timeline[1]?.author.toString());
      }
    });

    it('INC-12: refuses a resolved incident with 409 INVALID_STATE', async () => {
      const incident = await makeIncident({
        status: 'resolved',
        acknowledgedAt: EARLIER,
        resolvedAt: EARLIER,
      });
      const { agent } = await loginAs(app);

      const res = await agent.post(urlFor(incident.id, '/acknowledge'));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INVALID_STATE');
    });
  });

  describe('POST /incidents/:id/notes', () => {
    it('INC-14: adds an internal note without a version and returns its entry', async () => {
      const incident = await makeIncident({ version: 7 });
      const { agent, user } = await loginAs(app);

      const res = await agent
        .post(urlFor(incident.id, '/notes'))
        .send({ message: ' Paged the database on-call. ' });

      expect(res.status).toBe(201);
      const saved = await stored(incident.id);
      expect(saved.version).toBe(8);
      expect(saved.timeline).toHaveLength(2);
      expect(res.body.data).toEqual({
        id: saved.timeline[1]?._id.toString(),
        type: 'note',
        message: 'Paged the database on-call.',
        visibility: 'internal',
        authorId: user.id,
        authorName: user.name,
        at: saved.timeline[1]?.at.toISOString(),
      });
    });

    it('keeps every note when several arrive at once', async () => {
      const incident = await makeIncident();
      const { agent } = await loginAs(app);
      const messages = ['one', 'two', 'three', 'four', 'five'];

      await Promise.all(
        messages.map((message) => agent.post(urlFor(incident.id, '/notes')).send({ message })),
      );

      const saved = await stored(incident.id);
      expect(saved.version).toBe(5);
      expect(saved.timeline.flatMap((entry) => entry.message ?? []).sort()).toEqual(
        [...messages].sort(),
      );
    });

    it('INC-14: refuses an empty or oversized note', async () => {
      const incident = await makeIncident();
      const { agent } = await loginAs(app);

      const empty = await agent.post(urlFor(incident.id, '/notes')).send({ message: '   ' });
      const long = await agent
        .post(urlFor(incident.id, '/notes'))
        .send({ message: 'x'.repeat(2001) });

      expect(empty.status).toBe(400);
      expect(empty.body.error.details).toEqual([{ path: 'message', message: 'Write a note' }]);
      expect(long.status).toBe(400);
      expect((await stored(incident.id)).timeline).toHaveLength(1);
    });
  });

  describe('PATCH /incidents/:id', () => {
    it('edits the text and records a severity change', async () => {
      const incident = await makeIncident();
      const { agent, user } = await loginAs(app);

      const res = await agent
        .patch(urlFor(incident.id))
        .send({ expectedVersion: 0, title: 'Checkout is down', severity: 'SEV1' });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        title: 'Checkout is down',
        severity: 'SEV1',
        version: 1,
      });
      const saved = await stored(incident.id);
      expect(saved).toMatchObject({ title: 'Checkout is down', severity: 'SEV1', version: 1 });
      expect(saved.timeline.at(-1)).toMatchObject({
        type: 'severity_change',
        from: 'SEV3',
        to: 'SEV1',
        visibility: 'internal',
        authorName: user.name,
      });
    });

    it('writes nothing when the edit changes nothing', async () => {
      const incident = await makeIncident();
      const { agent } = await loginAs(app);
      const before = await stored(incident.id);

      const res = await agent
        .patch(urlFor(incident.id))
        .send({ expectedVersion: 0, title: before.title, severity: before.severity });

      expect(res.status).toBe(200);
      expect(res.body.data.version).toBe(0);
      expect(await stored(incident.id)).toEqual(before);
    });

    it('refuses a severity change once resolved, but still fixes text', async () => {
      const incident = await makeIncident({ status: 'resolved', resolvedAt: EARLIER });
      const { agent } = await loginAs(app);

      const severity = await agent
        .patch(urlFor(incident.id))
        .send({ expectedVersion: 0, severity: 'SEV1' });
      const text = await agent
        .patch(urlFor(incident.id))
        .send({ expectedVersion: 0, description: 'Cause: a bad config.' });

      expect(severity.status).toBe(409);
      expect(severity.body.error.code).toBe('INVALID_STATE');
      expect(text.status).toBe(200);
      expect(await stored(incident.id)).toMatchObject({
        severity: 'SEV3',
        description: 'Cause: a bad config.',
        version: 1,
      });
    });

    it('refuses a stale version, an empty edit and fields it does not own', async () => {
      const incident = await makeIncident({ version: 2 });
      const { agent } = await loginAs(app);
      const edit = (body: object) => agent.patch(urlFor(incident.id)).send(body);

      const stale = await edit({ expectedVersion: 1, title: 'Checkout is down' });
      const empty = await edit({ expectedVersion: 2 });
      const status = await edit({
        expectedVersion: 2,
        title: 'Checkout is down',
        status: 'resolved',
      });

      expect(stale.status).toBe(409);
      expect(stale.body.error.code).toBe('VERSION_CONFLICT');
      expect(empty.status).toBe(400);
      expect(empty.body.error.details).toEqual([
        { path: '', message: 'Send at least one field to change' },
      ]);
      expect(status.status).toBe(400);
      expect(await stored(incident.id)).toMatchObject({ status: 'investigating', version: 2 });
    });
  });

  describe('DELETE /incidents/:id', () => {
    it('INC-16: lets an admin delete an incident and refuses a responder', async () => {
      const incident = await makeIncident();
      const responder = await loginAs(app, 'responder');
      const admin = await loginAs(app, 'admin');

      const refused = await responder.agent.delete(urlFor(incident.id));
      expect(refused.status).toBe(403);
      expect(await IncidentModel.countDocuments()).toBe(1);

      const deleted = await admin.agent.delete(urlFor(incident.id));
      expect(deleted.status).toBe(204);
      expect(await IncidentModel.countDocuments()).toBe(0);
    });
  });

  it('answers 404 for an unknown incident on every action', async () => {
    const { agent } = await loginAs(app, 'admin');
    const move = { expectedVersion: 0, to: 'identified', message: 'Found it.' };

    const responses = [
      await agent.post(urlFor(UNKNOWN_ID, '/transitions')).send(move),
      await agent.post(urlFor(UNKNOWN_ID, '/acknowledge')),
      await agent.post(urlFor(UNKNOWN_ID, '/notes')).send({ message: 'Anyone here?' }),
      await agent.patch(urlFor(UNKNOWN_ID)).send({ expectedVersion: 0, title: 'New title' }),
      await agent.delete(urlFor(UNKNOWN_ID)),
    ];

    expect(responses.map((res) => [res.status, res.body.error.code])).toEqual(
      responses.map(() => [404, 'NOT_FOUND']),
    );
  });

  it('needs a session for every action', async () => {
    const incident = await makeIncident({ createdBy: (await makeUser())._id });

    const responses = [
      await request(app).post(urlFor(incident.id, '/transitions')),
      await request(app).post(urlFor(incident.id, '/acknowledge')),
      await request(app).post(urlFor(incident.id, '/notes')),
      await request(app).patch(urlFor(incident.id)),
      await request(app).delete(urlFor(incident.id)),
    ];

    expect(responses.map((res) => res.status)).toEqual([401, 401, 401, 401, 401]);
  });
});
