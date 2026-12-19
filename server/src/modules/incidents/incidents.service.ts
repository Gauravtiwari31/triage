import mongoose, { Types, type QueryFilter, type SortOrder, type UpdateQuery } from 'mongoose';
import { nextSequence } from '../../db/counter.model.js';
import { clock } from '../../lib/clock.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../lib/errors.js';
import { skipFor } from '../../lib/pagination.js';
import { containsText } from '../../lib/regex.js';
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
  type IncidentSort,
  type Severity,
  type Status,
  type TimelineEntry,
  type TimelineType,
  type Visibility,
} from './incident.model.js';
import type {
  CreateIncidentInput,
  ListIncidentsQuery,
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

/** An incident as the list sees it: services and people filled in, but no timeline. */
export interface IncidentSummaryDto {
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
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** An incident as the detail page sees it: the summary plus the whole timeline. */
export interface IncidentDto extends IncidentSummaryDto {
  timeline: TimelineEntryDto[];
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

/** What the list query reads back: the same document with `timeline` left out of the projection. */
type PopulatedIncidentSummary = Omit<PopulatedIncident, 'timeline'>;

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

function toIncidentSummaryDto(incident: PopulatedIncidentSummary): IncidentSummaryDto {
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
    version: incident.version,
    createdAt: incident.createdAt.toISOString(),
    updatedAt: incident.updatedAt.toISOString(),
  };
}

// One mapper for both shapes, so the list and the detail page can't drift apart.
function toIncidentDto(incident: PopulatedIncident): IncidentDto {
  return {
    ...toIncidentSummaryDto(incident),
    timeline: incident.timeline.map(toTimelineEntryDto),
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

/** `INC-42`, `inc42`, or the padded `INC-0042` the UI shows. Anything else is not a number. */
function incidentNumberFrom(q: string): number | null {
  // At most 9 digits, so the filter stays a safe integer; a longer one is read as title text.
  const digits = /^inc[-\s]?0*(\d{1,9})$/i.exec(q)?.[1];
  return digits === undefined ? null : Number(digits);
}

/** `q` searches one incident number exactly, or else the titles as plain text. */
function searchFilter(q: string | undefined): QueryFilter<Incident> {
  if (q === undefined) {
    return {};
  }
  const number = incidentNumberFrom(q);
  // containsText(), never a RegExp: user text with a NUL or a line separator in it would
  // otherwise reach MongoDB as a pattern it refuses to run (BUG-03, BUG-06).
  return number === null ? { title: containsText(q) } : { number };
}

function listFilter({ status, severity, service, q }: ListIncidentsQuery): QueryFilter<Incident> {
  return {
    // sanitizeFilter wraps a bare `{ $in: [...] }` in $eq, which casts to a 400 INVALID_ID:
    // trusted() says the operator is ours and not something a client sent.
    ...(status && { status: mongoose.trusted({ $in: status }) }),
    ...(severity && { severity: mongoose.trusted({ $in: severity }) }),
    // An id against the array field matches every incident that lists it; no operator needed.
    ...(service && { services: service }),
    ...searchFilter(q),
  };
}

/**
 * The chosen order, with `-number` as the tie-break the contract promises, so paging never shows
 * an incident twice or skips one. Not appended when `number` is already the key: one object
 * can't hold both directions, and appending it there would reverse the sort.
 *
 * `severity` needs no rank mapping: SEV1…SEV4 are stored as those strings, so ascending is
 * SEV1 first, which is what the contract asks for.
 */
function sortFor(sort: IncidentSort): Record<string, SortOrder> {
  const descending = sort.startsWith('-');
  const field = descending ? sort.slice(1) : sort;
  const order: SortOrder = descending ? -1 : 1;
  return field === 'number' ? { number: order } : { [field]: order, number: -1 };
}

/**
 * One page of the list, built but not run. Exported so the index test can `explain()` exactly
 * what the endpoint runs instead of a copy of it that could drift. Population is left to
 * listIncidents: those are separate lookups by `_id` and never part of this plan.
 */
export function incidentPageQuery(query: ListIncidentsQuery) {
  return IncidentModel.find(listFilter(query))
    .select('-timeline')
    .sort(sortFor(query.sort))
    .skip(skipFor(query))
    .limit(query.limit);
}

export interface IncidentPage {
  incidents: IncidentSummaryDto[];
  total: number;
}

/**
 * The incident list: filters, search and order from the query, with the total the page meta
 * needs. A page past the end is simply empty, with the real total.
 */
export async function listIncidents(query: ListIncidentsQuery): Promise<IncidentPage> {
  const pageQuery = incidentPageQuery(query);
  const [incidents, total] = await Promise.all([
    // The same narrow projections as the detail page: no emails, no password hashes.
    pageQuery
      .populate('services', 'name tier isArchived')
      .populate('commander', 'name')
      .populate('createdBy', 'name')
      .lean<PopulatedIncidentSummary[]>(),
    // getFilter() is the page query's own filter, so the count can never drift from the rows.
    IncidentModel.countDocuments(pageQuery.getFilter()),
  ]);
  return { incidents: incidents.map(toIncidentSummaryDto), total };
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
