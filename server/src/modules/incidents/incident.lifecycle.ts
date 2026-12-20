import type { Types } from 'mongoose';
import { ConflictError } from '../../lib/errors.js';
import type { Incident, Severity, Status, TimelineEntry } from './incident.model.js';

// The incident rules as pure functions: no database, no clock, no HTTP. The service loads the
// incident, asks these functions what the write should be, then applies it in one atomic update.
// The rules are written down in docs/REQUIREMENTS.md §6; the unit tests check every one.

/** Who is acting, as the timeline records them. */
export interface Actor {
  id: Types.ObjectId;
  name: string;
}

export type NewTimelineEntry = Omit<TimelineEntry, '_id'>;

export function isOpen(status: Status): boolean {
  return status !== 'resolved';
}

/**
 * Whether an incident at this severity can reach the public status page. The same rule as the
 * IMPACT table in ../status/status.rules.ts, which maps SEV4 to no impact at all: keep the two
 * in step. A transition message is only a public update when the incident itself is public, so
 * this decides the visibility of the entry at the moment it is written (BUG-09).
 */
export function isPublicSeverity(severity: Severity): boolean {
  return severity !== 'SEV4';
}

/**
 * An open incident can move to any other status. A resolved one can only be reopened, which
 * moves it back to investigating. Staying put is never a transition.
 */
export function canTransition(from: Status, to: Status): boolean {
  if (from === to) return false;
  return from !== 'resolved' || to === 'investigating';
}

export interface TransitionChange {
  set: { status: Status; resolvedAt?: Date | null; acknowledgedAt?: Date };
  entry: NewTimelineEntry;
  /** resolved → investigating: the caller also adds one to reopenCount. */
  isReopen: boolean;
}

export function planTransition(
  incident: Pick<Incident, 'status' | 'acknowledgedAt' | 'severity'>,
  to: Status,
  message: string,
  actor: Actor,
  now: Date,
): TransitionChange {
  const from = incident.status;
  if (!canTransition(from, to)) {
    throw new ConflictError(
      from === to
        ? `The incident is already ${to}.`
        : 'A resolved incident can only be reopened, which moves it back to investigating.',
      { code: 'INVALID_TRANSITION' },
    );
  }

  const isReopen = from === 'resolved';
  const set: TransitionChange['set'] = { status: to };
  if (to === 'resolved') {
    set.resolvedAt = now;
    // Resolving an incident nobody acknowledged still marks the moment someone responded.
    if (incident.acknowledgedAt === null) set.acknowledgedAt = now;
  }
  if (isReopen) set.resolvedAt = null;

  return {
    set,
    isReopen,
    // Transition messages are the public updates on the status page — except on a SEV4, which
    // never reaches it, so the message stays between the responders. Settled here rather than
    // when the page is built: raising the severity later must not publish it after the fact.
    entry: {
      type: isReopen ? 'reopened' : 'status_change',
      from,
      to,
      message,
      visibility: isPublicSeverity(incident.severity) ? 'public' : 'internal',
      ...by(actor, now),
    },
  };
}

export interface AcknowledgeChange {
  set: { acknowledgedAt: Date; commander?: Types.ObjectId };
  entry: NewTimelineEntry;
}

/** Null when someone already acknowledged: acknowledging twice changes nothing. */
export function planAcknowledge(
  incident: Pick<Incident, 'status' | 'acknowledgedAt' | 'commander'>,
  actor: Actor,
  now: Date,
): AcknowledgeChange | null {
  if (!isOpen(incident.status)) {
    throw new ConflictError('A resolved incident cannot be acknowledged.', {
      code: 'INVALID_STATE',
    });
  }
  if (incident.acknowledgedAt !== null) return null;

  return {
    // The first responder becomes the commander unless someone already is.
    set: { acknowledgedAt: now, ...(incident.commander === null && { commander: actor.id }) },
    entry: { type: 'acknowledged', visibility: 'internal', ...by(actor, now) },
  };
}

export interface IncidentEdit {
  title?: string;
  description?: string;
  severity?: Severity;
}

export interface EditChange {
  set: IncidentEdit;
  /** A severity_change entry when the severity moved; plain text edits leave no entry. */
  entry: NewTimelineEntry | null;
}

/** Null when the edit changes nothing. */
export function planEdit(
  incident: Pick<Incident, 'status' | 'title' | 'description' | 'severity'>,
  edit: IncidentEdit,
  actor: Actor,
  now: Date,
): EditChange | null {
  const set: IncidentEdit = {};
  if (edit.title !== undefined && edit.title !== incident.title) set.title = edit.title;
  if (edit.description !== undefined && edit.description !== incident.description) {
    set.description = edit.description;
  }

  let entry: NewTimelineEntry | null = null;
  if (edit.severity !== undefined && edit.severity !== incident.severity) {
    if (!isOpen(incident.status)) {
      throw new ConflictError('A resolved incident keeps its severity. Reopen it first.', {
        code: 'INVALID_STATE',
      });
    }
    set.severity = edit.severity;
    entry = {
      type: 'severity_change',
      from: incident.severity,
      to: edit.severity,
      visibility: 'internal',
      ...by(actor, now),
    };
  }

  return Object.keys(set).length === 0 ? null : { set, entry };
}

/** Notes are for the responders only; they never reach the status page. */
export function noteEntry(message: string, actor: Actor, now: Date): NewTimelineEntry {
  return { type: 'note', message, visibility: 'internal', ...by(actor, now) };
}

function by(actor: Actor, now: Date): Pick<TimelineEntry, 'author' | 'authorName' | 'at'> {
  return { author: actor.id, authorName: actor.name, at: now };
}
