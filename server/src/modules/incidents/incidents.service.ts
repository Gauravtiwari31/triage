import mongoose, { Types, type UpdateQuery } from 'mongoose';
import { nextSequence } from '../../db/counter.model.js';
import { clock } from '../../lib/clock.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../lib/errors.js';
import type { ServiceTier } from '../services/service.model.js';
import { findActiveServiceIds } from '../services/services.service.js';
import type { UserDto } from '../users/users.service.js';
import {
  isOpen,
  noteEntry,
  planAcknowledge,
  planEdit,
  planTransition,
  type Actor,
} from './incident.lifecycle.js';
import {
  IncidentModel,
  STATUSES,
  type Incident,
  type Severity,
  type Status,
  type TimelineEntry,
  type TimelineType,
  type Visibility,
} from './incident.model.js';
import type {
  CreateIncidentInput,
  TransitionIncidentInput,
  UpdateIncidentInput,
} from './incidents.schemas.js';

export interface ServiceRefDto {
  id: string;
  name: string;
  tier: ServiceTier;
  isArchived: boolean;
}

export interface UserRefDto {
  id: string;
  name: string;
}

export interface TimelineEntryDto {
  id: string;
  type: TimelineType;
  from?: string;
  to?: string;
  message?: string;
  visibility: Visibility;
  authorId: string;
  authorName: string;
  at: string;
}

/** An incident as the detail page sees it: services and people filled in. */
export interface IncidentDto {
  id: string;
  number: number;
  title: string;
  description: string;
  severity: Severity;
  status: Status;
  services: ServiceRefDto[];
  commander: UserRefDto | null;
  createdBy: UserRefDto | null;
  startedAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  reopenCount: number;
  timeline: TimelineEntryDto[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface PopulatedService {
  _id: Types.ObjectId;
  name: string;
  tier: ServiceTier;
  isArchived: boolean;
}

interface PopulatedUser {
  _id: Types.ObjectId;
  name: string;
}

type PopulatedIncident = Omit<Incident, 'services' | 'commander' | 'createdBy'> & {
  _id: Types.ObjectId;
  services: PopulatedService[];
  commander: PopulatedUser | null;
  createdBy: PopulatedUser | null;
};

function toUserRef(user: PopulatedUser | null): UserRefDto | null {
  return user ? { id: user._id.toString(), name: user.name } : null;
}

function toTimelineEntryDto(entry: TimelineEntry): TimelineEntryDto {
  return {
    id: entry._id.toString(),
    type: entry.type,
    from: entry.from,
    to: entry.to,
    message: entry.message,
    visibility: entry.visibility,
    authorId: entry.author.toString(),
    authorName: entry.authorName,
    at: entry.at.toISOString(),
  };
}

function toIncidentDto(incident: PopulatedIncident): IncidentDto {
  return {
    id: incident._id.toString(),
    number: incident.number,
    title: incident.title,
    description: incident.description,
    severity: incident.severity,
    status: incident.status,
    services: incident.services.map((service) => ({
      id: service._id.toString(),
      name: service.name,
      tier: service.tier,
      isArchived: service.isArchived,
    })),
    commander: toUserRef(incident.commander),
    createdBy: toUserRef(incident.createdBy),
    startedAt: incident.startedAt.toISOString(),
    acknowledgedAt: incident.acknowledgedAt?.toISOString() ?? null,
    resolvedAt: incident.resolvedAt?.toISOString() ?? null,
    reopenCount: incident.reopenCount,
    timeline: incident.timeline.map(toTimelineEntryDto),
    version: incident.version,
    createdAt: incident.createdAt.toISOString(),
    updatedAt: incident.updatedAt.toISOString(),
  };
}

function notFound(): NotFoundError {
  return new NotFoundError('Incident not found.');
}

function versionConflict(expected: number, current: number): ConflictError {
  return new ConflictError('This incident changed since you loaded it.', {
    code: 'VERSION_CONFLICT',
    details: [{ path: 'version', message: `expected ${expected}, current ${current}` }],
  });
}

function toActor(user: UserDto): Actor {
  return { id: new Types.ObjectId(user.id), name: user.name };
}

export async function getIncident(id: string): Promise<IncidentDto> {
  // Populate only names and the fields the page shows: emails and password hashes never load.
  const incident = await IncidentModel.findById(id)
    .populate('services', 'name tier isArchived')
    .populate('commander', 'name')
    .populate('createdBy', 'name')
    .lean<PopulatedIncident>();
  if (!incident) {
    throw notFound();
  }
  return toIncidentDto(incident);
}

/**
 * Declares an incident: status investigating, number from the counter, and a "declared"
 * timeline entry. Every listed service must exist and not be archived.
 */
export async function createIncident(
  input: CreateIncidentInput,
  author: UserDto,
): Promise<IncidentDto> {
  const activeIds = await findActiveServiceIds(input.services);
  const invalid = input.services.flatMap((id, index) =>
    activeIds.has(id.toLowerCase())
      ? []
      : [{ path: `services.${index}`, message: 'Unknown or archived service' }],
  );
  if (invalid.length > 0) {
    throw new BadRequestError('Some of the chosen services do not exist or are archived.', {
      code: 'INVALID_SERVICE',
      details: invalid,
    });
  }

  const now = clock.now();
  const incident = await IncidentModel.create({
    number: await nextSequence('incident'),
    title: input.title,
    description: input.description ?? '',
    severity: input.severity,
    status: 'investigating',
    services: input.services,
    createdBy: author.id,
    // Validation allows a minute of clock skew; storing it as now keeps startedAt from ever
    // being after the declaration (and keeps MTTA from going negative).
    startedAt: input.startedAt && input.startedAt < now ? input.startedAt : now,
    timeline: [
      {
        type: 'declared',
        visibility: 'internal',
        author: author.id,
        authorName: author.name,
        at: now,
      },
    ],
  });
  return getIncident(incident.id);
}

/** Loads what the lifecycle rules look at. */
async function loadForWrite(id: string) {
  const incident = await IncidentModel.findById(id)
    .select('title description severity status commander acknowledgedAt version')
    .lean();
  if (!incident) {
    throw notFound();
  }
  return incident;
}

/**
 * Compare-and-set: one atomic update that only matches while the incident is still at
 * `expectedVersion`. MongoDB runs updates to one document one at a time, so when two responders
 * send the same version, the first bumps it and the second matches nothing: no update is lost.
 */
async function writeAtVersion(
  id: string,
  expectedVersion: number,
  update: UpdateQuery<Incident>,
): Promise<IncidentDto> {
  const written = await IncidentModel.findOneAndUpdate(
    { _id: id, version: expectedVersion },
    { ...update, $inc: { ...update.$inc, version: 1 } },
    { runValidators: true },
  )
    .select('_id')
    .lean();
  if (!written) {
    const { version } = await loadForWrite(id); // 404 if it was deleted in the meantime
    throw versionConflict(expectedVersion, version);
  }
  return getIncident(id);
}

/**
 * Loads the incident for a write that must see the version the client saw. Checked before any
 * rule runs: someone working from a stale page should hear "this changed", not "you can't do that".
 */
async function loadAtVersion(id: string, expectedVersion: number) {
  const incident = await loadForWrite(id);
  if (incident.version !== expectedVersion) {
    throw versionConflict(expectedVersion, incident.version);
  }
  return incident;
}

/** Moves the incident to another status. The message becomes the public update. */
export async function transitionIncident(
  id: string,
  { expectedVersion, to, message }: TransitionIncidentInput,
  user: UserDto,
): Promise<IncidentDto> {
  const incident = await loadAtVersion(id, expectedVersion);
  const change = planTransition(incident, to, message, toActor(user), clock.now());
  return writeAtVersion(id, expectedVersion, {
    $set: change.set,
    $push: { timeline: change.entry },
    ...(change.isReopen && { $inc: { reopenCount: 1 } }),
  });
}

/** Edits the title, description or severity. An edit that changes nothing writes nothing. */
export async function updateIncident(
  id: string,
  { expectedVersion, ...edit }: UpdateIncidentInput,
  user: UserDto,
): Promise<IncidentDto> {
  const incident = await loadAtVersion(id, expectedVersion);
  const change = planEdit(incident, edit, toActor(user), clock.now());
  if (!change) {
    return getIncident(id);
  }
  return writeAtVersion(id, expectedVersion, {
    $set: change.set,
    ...(change.entry && { $push: { timeline: change.entry } }),
  });
}

/**
 * Marks the first response. Repeating it changes nothing, so it needs no version: the update only
 * matches while nobody has acknowledged, and two people pressing at once leave one entry.
 */
export async function acknowledgeIncident(id: string, user: UserDto): Promise<IncidentDto> {
  const incident = await loadForWrite(id);
  const change = planAcknowledge(incident, toActor(user), clock.now());
  if (change) {
    await IncidentModel.updateOne(
      { _id: id, acknowledgedAt: null },
      { $set: change.set, $push: { timeline: change.entry }, $inc: { version: 1 } },
      { runValidators: true },
    );
  }
  return getIncident(id);
}

/** Adds an internal note and returns its entry. Notes only append, so they need no version. */
export async function addNote(
  id: string,
  message: string,
  user: UserDto,
): Promise<TimelineEntryDto> {
  const entry = { _id: new Types.ObjectId(), ...noteEntry(message, toActor(user), clock.now()) };
  const { matchedCount } = await IncidentModel.updateOne(
    { _id: id },
    { $push: { timeline: entry }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (matchedCount === 0) {
    throw notFound();
  }
  return toTimelineEntryDto(entry);
}

export async function deleteIncident(id: string): Promise<void> {
  const { deletedCount } = await IncidentModel.deleteOne({ _id: id });
  if (deletedCount === 0) {
    throw notFound();
  }
}

/** What the public status page may know about an open incident: no people and no internal entries. */
export interface OpenIncident {
  number: number;
  title: string;
  severity: Severity;
  status: Status;
  serviceIds: string[];
  startedAt: Date;
  publicUpdates: { status: string; message: string; at: Date }[];
}

export async function findOpenIncidents(): Promise<OpenIncident[]> {
  const incidents = await IncidentModel.find({
    status: mongoose.trusted({ $in: STATUSES.filter(isOpen) }),
  })
    .select('number title severity status services startedAt timeline')
    .lean();
  return incidents.map((incident) => ({
    number: incident.number,
    title: incident.title,
    severity: incident.severity,
    status: incident.status,
    serviceIds: incident.services.map(String),
    startedAt: incident.startedAt,
    publicUpdates: incident.timeline.flatMap(({ visibility, to, message, at }) =>
      visibility === 'public' && to && message ? [{ status: to, message, at }] : [],
    ),
  }));
}

/** Whether any incident lists the service. Handed to the services module by routes.ts. */
export async function isServiceInUse(serviceId: string): Promise<boolean> {
  return (await IncidentModel.exists({ services: serviceId })) !== null;
}
