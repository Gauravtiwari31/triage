import type { Types } from 'mongoose';
import { nextSequence } from '../../db/counter.model.js';
import { clock } from '../../lib/clock.js';
import { BadRequestError, NotFoundError } from '../../lib/errors.js';
import type { ServiceTier } from '../services/service.model.js';
import { findActiveServiceIds } from '../services/services.service.js';
import type { UserDto } from '../users/users.service.js';
import {
  IncidentModel,
  type Incident,
  type Severity,
  type Status,
  type TimelineEntry,
  type TimelineType,
  type Visibility,
} from './incident.model.js';
import type { CreateIncidentInput } from './incidents.schemas.js';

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

export async function getIncident(id: string): Promise<IncidentDto> {
  // Populate only names and the fields the page shows: emails and password hashes never load.
  const incident = await IncidentModel.findById(id)
    .populate('services', 'name tier isArchived')
    .populate('commander', 'name')
    .populate('createdBy', 'name')
    .lean<PopulatedIncident>();
  if (!incident) {
    throw new NotFoundError('Incident not found.');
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

/** Whether any incident lists the service. Handed to the services module by routes.ts. */
export async function isServiceInUse(serviceId: string): Promise<boolean> {
  return (await IncidentModel.exists({ services: serviceId })) !== null;
}
