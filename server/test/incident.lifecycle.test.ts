import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ConflictError } from '../src/lib/errors.js';
import {
  canTransition,
  noteEntry,
  planAcknowledge,
  planEdit,
  planTransition,
  type Actor,
} from '../src/modules/incidents/incident.lifecycle.js';
import type { Status } from '../src/modules/incidents/incident.model.js';

const NOW = new Date('2026-12-13T10:00:00.000Z');
const EARLIER = new Date('2026-12-13T09:30:00.000Z');
const ACTOR: Actor = { id: new Types.ObjectId(), name: 'Asha Rao' };
const OTHER_ID = new Types.ObjectId();

/** Runs fn and says what it threw: a ConflictError's code, or why there was none. */
function conflictCode(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return error instanceof ConflictError ? error.code : `not a ConflictError: ${String(error)}`;
  }
  return 'nothing was thrown';
}

describe('incident lifecycle', () => {
  // Written out by hand from the table in REQUIREMENTS.md §6, so the test doesn't share
  // logic with the code it checks.
  const TABLE: [string, Status, Status, boolean][] = [
    ['LIF-01', 'investigating', 'investigating', false],
    ['LIF-02', 'investigating', 'identified', true],
    ['LIF-03', 'investigating', 'monitoring', true],
    ['LIF-04', 'investigating', 'resolved', true],
    ['LIF-05', 'identified', 'investigating', true],
    ['LIF-06', 'identified', 'identified', false],
    ['LIF-07', 'identified', 'monitoring', true],
    ['LIF-08', 'identified', 'resolved', true],
    ['LIF-09', 'monitoring', 'investigating', true],
    ['LIF-10', 'monitoring', 'identified', true],
    ['LIF-11', 'monitoring', 'monitoring', false],
    ['LIF-12', 'monitoring', 'resolved', true],
    ['LIF-13', 'resolved', 'investigating', true],
    ['LIF-14', 'resolved', 'identified', false],
    ['LIF-15', 'resolved', 'monitoring', false],
    ['LIF-16', 'resolved', 'resolved', false],
  ];

  describe('canTransition', () => {
    it.each(TABLE)('%s: %s → %s allowed: %s', (_id, from, to, allowed) => {
      expect(canTransition(from, to)).toBe(allowed);
    });
  });

  describe('planTransition', () => {
    it('records a move as a public status_change entry by the actor', () => {
      const change = planTransition(
        { status: 'investigating', acknowledgedAt: EARLIER },
        'identified',
        'Found it: a bad deploy.',
        ACTOR,
        NOW,
      );

      expect(change).toEqual({
        set: { status: 'identified' },
        isReopen: false,
        entry: {
          type: 'status_change',
          from: 'investigating',
          to: 'identified',
          message: 'Found it: a bad deploy.',
          visibility: 'public',
          author: ACTOR.id,
          authorName: 'Asha Rao',
          at: NOW,
        },
      });
    });

    it('sets resolvedAt on resolve and keeps an earlier acknowledgedAt', () => {
      const change = planTransition(
        { status: 'monitoring', acknowledgedAt: EARLIER },
        'resolved',
        'Error rates are back to normal.',
        ACTOR,
        NOW,
      );

      expect(change.set).toEqual({ status: 'resolved', resolvedAt: NOW });
    });

    it('also sets acknowledgedAt when resolving an incident nobody acknowledged', () => {
      const change = planTransition(
        { status: 'investigating', acknowledgedAt: null },
        'resolved',
        'False alarm.',
        ACTOR,
        NOW,
      );

      expect(change.set).toEqual({ status: 'resolved', resolvedAt: NOW, acknowledgedAt: NOW });
    });

    it('reopens a resolved incident: clears resolvedAt and writes a public reopened entry', () => {
      const change = planTransition(
        { status: 'resolved', acknowledgedAt: EARLIER },
        'investigating',
        'The errors are back.',
        ACTOR,
        NOW,
      );

      expect(change.isReopen).toBe(true);
      expect(change.set).toEqual({ status: 'investigating', resolvedAt: null });
      expect(change.entry).toMatchObject({
        type: 'reopened',
        from: 'resolved',
        to: 'investigating',
        visibility: 'public',
      });
    });

    it('rejects a move the table does not allow with INVALID_TRANSITION', () => {
      expect(
        conflictCode(() =>
          planTransition(
            { status: 'resolved', acknowledgedAt: EARLIER },
            'monitoring',
            'x',
            ACTOR,
            NOW,
          ),
        ),
      ).toBe('INVALID_TRANSITION');
      expect(
        conflictCode(() =>
          planTransition(
            { status: 'identified', acknowledgedAt: EARLIER },
            'identified',
            'x',
            ACTOR,
            NOW,
          ),
        ),
      ).toBe('INVALID_TRANSITION');
    });
  });

  describe('planAcknowledge', () => {
    it('sets acknowledgedAt and makes the actor commander when there is none', () => {
      const change = planAcknowledge(
        { status: 'investigating', acknowledgedAt: null, commander: null },
        ACTOR,
        NOW,
      );

      expect(change).toEqual({
        set: { acknowledgedAt: NOW, commander: ACTOR.id },
        entry: {
          type: 'acknowledged',
          visibility: 'internal',
          author: ACTOR.id,
          authorName: 'Asha Rao',
          at: NOW,
        },
      });
    });

    it('keeps an existing commander', () => {
      const change = planAcknowledge(
        { status: 'identified', acknowledgedAt: null, commander: OTHER_ID },
        ACTOR,
        NOW,
      );

      expect(change?.set).toEqual({ acknowledgedAt: NOW });
    });

    it('returns null when already acknowledged, so a repeat changes nothing', () => {
      expect(
        planAcknowledge(
          { status: 'monitoring', acknowledgedAt: EARLIER, commander: OTHER_ID },
          ACTOR,
          NOW,
        ),
      ).toBeNull();
    });

    it('rejects a resolved incident with INVALID_STATE', () => {
      expect(
        conflictCode(() =>
          planAcknowledge(
            { status: 'resolved', acknowledgedAt: EARLIER, commander: null },
            ACTOR,
            NOW,
          ),
        ),
      ).toBe('INVALID_STATE');
    });
  });

  describe('planEdit', () => {
    const OPEN = {
      status: 'identified' as const,
      title: 'Checkout API returning 502s',
      description: '',
      severity: 'SEV2' as const,
    };

    it('changes text fields without a timeline entry', () => {
      const change = planEdit(OPEN, { title: 'Checkout 502s for card payments' }, ACTOR, NOW);

      expect(change).toEqual({ set: { title: 'Checkout 502s for card payments' }, entry: null });
    });

    it('records a severity change as an internal entry with from and to', () => {
      const change = planEdit(OPEN, { severity: 'SEV1' }, ACTOR, NOW);

      expect(change?.set).toEqual({ severity: 'SEV1' });
      expect(change?.entry).toMatchObject({
        type: 'severity_change',
        from: 'SEV2',
        to: 'SEV1',
        visibility: 'internal',
        author: ACTOR.id,
      });
    });

    it('returns null when nothing would change', () => {
      expect(
        planEdit(OPEN, { title: OPEN.title, description: '', severity: 'SEV2' }, ACTOR, NOW),
      ).toBeNull();
    });

    it('refuses to change the severity of a resolved incident, but allows text fixes', () => {
      const resolved = { ...OPEN, status: 'resolved' as const };

      expect(conflictCode(() => planEdit(resolved, { severity: 'SEV3' }, ACTOR, NOW))).toBe(
        'INVALID_STATE',
      );
      expect(planEdit(resolved, { description: 'Root cause: a bad config.' }, ACTOR, NOW)).toEqual({
        set: { description: 'Root cause: a bad config.' },
        entry: null,
      });
    });
  });

  it('writes notes as internal entries', () => {
    expect(noteEntry('Paged the database on-call.', ACTOR, NOW)).toEqual({
      type: 'note',
      message: 'Paged the database on-call.',
      visibility: 'internal',
      author: ACTOR.id,
      authorName: 'Asha Rao',
      at: NOW,
    });
  });
});
