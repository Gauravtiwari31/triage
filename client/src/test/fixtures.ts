import type { User } from '../api/auth';
import type { ApiPage } from '../api/http';
import type { Incident, IncidentSummary, TimelineEntry } from '../api/incidents';
import type { Service } from '../api/services';
import type { StatusPage } from '../api/status';

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: '675a1c0e9b1e8a0012ab34cd',
    name: 'Gaurav',
    email: 'gaurav@example.com',
    role: 'responder',
    createdAt: '2026-12-11T10:00:00.000Z',
    ...overrides,
  };
}

export function makeService(overrides: Partial<Service> = {}): Service {
  return {
    id: '675a1c0e9b1e8a0012ab0001',
    name: 'Checkout API',
    slug: 'checkout-api',
    description: 'Takes payments',
    tier: 'critical',
    ownerTeam: 'Payments',
    isArchived: false,
    createdAt: '2026-12-11T10:00:00.000Z',
    updatedAt: '2026-12-11T10:00:00.000Z',
    ...overrides,
  };
}

export function makeTimelineEntry(overrides: Partial<TimelineEntry> = {}): TimelineEntry {
  return {
    id: '675a1c0e9b1e8a0012ab2001',
    type: 'declared',
    visibility: 'internal',
    authorId: '675a1c0e9b1e8a0012ab34cd',
    authorName: 'Gaurav',
    at: '2026-12-17T08:05:00.000Z',
    ...overrides,
  };
}

export function makeIncident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: '675a1c0e9b1e8a0012ab1001',
    number: 42,
    title: 'Checkout is returning 502s',
    description: '',
    severity: 'SEV2',
    status: 'investigating',
    services: [
      { id: '675a1c0e9b1e8a0012ab0001', name: 'Checkout API', tier: 'critical', isArchived: false },
    ],
    commander: null,
    createdBy: { id: '675a1c0e9b1e8a0012ab34cd', name: 'Gaurav' },
    startedAt: '2026-12-17T08:00:00.000Z',
    acknowledgedAt: null,
    resolvedAt: null,
    reopenCount: 0,
    timeline: [makeTimelineEntry()],
    version: 1,
    createdAt: '2026-12-17T08:05:00.000Z',
    updatedAt: '2026-12-17T08:05:00.000Z',
    ...overrides,
  };
}

/** A page as GET /incidents answers it: these incidents, out of `total`. */
export function makeIncidentPage(
  incidents: IncidentSummary[],
  { page = 1, total = incidents.length }: { page?: number; total?: number } = {},
): ApiPage<IncidentSummary> {
  return {
    data: incidents,
    meta: { page, limit: 20, total, totalPages: Math.ceil(total / 20) },
  };
}

/** Nothing wrong, and no services. */
export function makeStatusPage(overrides: Partial<StatusPage> = {}): StatusPage {
  return {
    overall: 'operational',
    services: [],
    activeIncidents: [],
    generatedAt: '2026-12-17T09:00:00.000Z',
    ...overrides,
  };
}
