import { hash } from 'bcryptjs';
import type { Types } from 'mongoose';
import { CounterModel, nextSequence } from '../src/db/counter.model.js';
import { toSlug } from '../src/lib/slug.js';
import { isPublicSeverity } from '../src/modules/incidents/incident.lifecycle.js';
import {
  IncidentModel,
  type Severity,
  type Status,
  type TimelineEntry,
} from '../src/modules/incidents/incident.model.js';
import { ServiceModel, type ServiceTier } from '../src/modules/services/service.model.js';
import { UserModel, type Role } from '../src/modules/users/user.model.js';

// Writes straight to the models (like a migration would): the demo history is back-dated past
// what the API allows, and it must not depend on API code that is still being written.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const RESOLVED_INCIDENTS = 38;
const HISTORY_DAYS = 45;

export const DEMO_USERS = {
  admin: { email: 'admin@triage.demo', name: 'Demo Admin' },
  responder: { email: 'responder@triage.demo', name: 'Demo Responder' },
} as const;

/** Used when no SEED_*_PASSWORD is set, outside production only. Published in the README. */
export const DEMO_DEV_PASSWORDS = {
  admin: 'triage-admin-demo',
  responder: 'triage-responder-demo',
} as const;

const SERVICES: { name: string; tier: ServiceTier; description: string; ownerTeam: string }[] = [
  {
    name: 'Payments API',
    tier: 'critical',
    description: 'Card, UPI and wallet payments for checkout.',
    ownerTeam: 'Payments',
  },
  {
    name: 'Auth Service',
    tier: 'critical',
    description: 'Sign-in, sessions and tokens.',
    ownerTeam: 'Identity',
  },
  {
    name: 'Web Frontend',
    tier: 'high',
    description: 'The customer-facing web app.',
    ownerTeam: 'Web',
  },
  {
    name: 'Notifications',
    tier: 'standard',
    description: 'Email, SMS and push messages.',
    ownerTeam: 'Growth',
  },
  {
    name: 'Search API',
    tier: 'high',
    description: 'Product search and suggestions.',
    ownerTeam: 'Search',
  },
  {
    name: 'Data Pipeline',
    tier: 'standard',
    description: 'Nightly ETL into the analytics warehouse.',
    ownerTeam: 'Data',
  },
];

const TITLES: Record<string, string[]> = {
  'Payments API': [
    'Checkout API returning 502s',
    'Card payments timing out',
    'UPI payments stuck in pending',
  ],
  'Auth Service': [
    'Sign-in failing for SSO users',
    'Token refresh errors after deploy',
    'Elevated 401s on session checks',
  ],
  'Web Frontend': [
    'Blank page on Safari',
    'Static assets returning 404 after release',
    'Slow first paint on product pages',
  ],
  Notifications: [
    'Order emails delayed by two hours',
    'Push notifications not delivered on Android',
    'SMS provider rate-limiting us',
  ],
  'Search API': [
    'Search returning no results for some queries',
    'Search latency above 3 seconds',
    'Search index rebuild stuck',
  ],
  'Data Pipeline': [
    'Nightly ETL failed at the load step',
    'Dashboards showing six-hour-old data',
    'Event consumer lag growing',
  ],
};

const CAUSES = [
  'a bad deploy',
  'an expired TLS certificate',
  'a full disk on the primary database',
  'an outage at a third-party provider',
  'a misconfigured feature flag',
  'an exhausted connection pool',
];

const NOTES = [
  'Paged the on-call database engineer.',
  'Customer support has a holding reply for tickets.',
  'Opened a ticket with the provider.',
  'Rolled back the last release on one canary first.',
];

/** mulberry32: a tiny seeded PRNG, so the demo data comes out the same on every run. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = () => number;

function pick<T>(random: Random, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    throw new Error('pick() needs a non-empty list');
  }
  return item;
}

function between(random: Random, min: number, max: number): number {
  return min + random() * (max - min);
}

/** About 10% SEV1, 25% SEV2, 40% SEV3 and 25% SEV4. */
function pickSeverity(random: Random): Severity {
  const roll = random();
  if (roll < 0.1) return 'SEV1';
  if (roll < 0.35) return 'SEV2';
  if (roll < 0.75) return 'SEV3';
  return 'SEV4';
}

interface Person {
  _id: Types.ObjectId;
  name: string;
}

interface IncidentPlan {
  title: string;
  severity: Severity;
  status: Status;
  services: Types.ObjectId[];
  createdBy: Person;
  commander: Person | null;
  startedAt: Date;
  acknowledgedAt: Date | null;
  resolvedAt: Date | null;
  timeline: Omit<TimelineEntry, '_id'>[];
}

function entry(
  type: TimelineEntry['type'],
  author: Person,
  at: Date,
  extra: Partial<Pick<TimelineEntry, 'from' | 'to' | 'message'>> & {
    visibility?: TimelineEntry['visibility'];
  } = {},
): Omit<TimelineEntry, '_id'> {
  const { visibility = 'internal', ...rest } = extra;
  return { type, visibility, author: author._id, authorName: author.name, at, ...rest };
}

/** A past incident that went investigating → identified → monitoring → resolved. */
function resolvedIncident(
  random: Random,
  startedAt: Date,
  serviceIds: Map<string, Types.ObjectId>,
  people: Person[],
): IncidentPlan {
  const serviceName = pick(random, SERVICES).name;
  const services = [serviceIds.get(serviceName)];
  if (random() < 0.2) {
    services.push(serviceIds.get(pick(random, SERVICES).name));
  }
  const uniqueServices = [...new Set(services.filter((id) => id !== undefined))];

  const declarer = pick(random, people);
  const commander = pick(random, people);
  // Decided before the timeline, because it decides who may read the transition messages: on a
  // SEV4 they never reach the status page, so the seed writes them internal, as the API does.
  const severity = pickSeverity(random);
  const moveVisibility = isPublicSeverity(severity) ? ('public' as const) : ('internal' as const);
  const start = startedAt.getTime();
  const acknowledgedAt = new Date(start + between(random, 2, 30) * MINUTE);
  const resolvedAt = new Date(
    Math.max(start + between(random, 20, 8 * 60) * MINUTE, acknowledgedAt.getTime() + 10 * MINUTE),
  );
  const span = resolvedAt.getTime() - acknowledgedAt.getTime();
  const identifiedAt = new Date(acknowledgedAt.getTime() + span * 0.3);
  const monitoringAt = new Date(acknowledgedAt.getTime() + span * 0.7);

  const timeline = [
    entry('declared', declarer, startedAt),
    entry('acknowledged', commander, acknowledgedAt),
    entry('status_change', commander, identifiedAt, {
      from: 'investigating',
      to: 'identified',
      message: `Cause found: ${pick(random, CAUSES)}. Working on a fix.`,
      visibility: moveVisibility,
    }),
  ];
  if (random() < 0.3) {
    timeline.push(
      entry('note', commander, new Date(identifiedAt.getTime() + MINUTE), {
        message: pick(random, NOTES),
      }),
    );
  }
  timeline.push(
    entry('status_change', commander, monitoringAt, {
      from: 'identified',
      to: 'monitoring',
      message: 'A fix is live. Watching error rates before closing.',
      visibility: moveVisibility,
    }),
    entry('status_change', commander, resolvedAt, {
      from: 'monitoring',
      to: 'resolved',
      message: 'Error rates are back to normal. Resolved.',
      visibility: moveVisibility,
    }),
  );

  return {
    title: pick(random, TITLES[serviceName] ?? ['Service degraded']),
    severity,
    status: 'resolved',
    services: uniqueServices,
    createdBy: declarer,
    commander,
    startedAt,
    acknowledgedAt,
    resolvedAt,
    timeline,
  };
}

export interface SeedOptions {
  adminPassword: string;
  responderPassword: string;
  bcryptRounds: number;
  /** The moment the demo history ends; incidents are placed relative to it. */
  now: Date;
}

export interface SeedSummary {
  users: number;
  services: number;
  incidents: number;
  openIncidents: number;
}

/** True when nothing the seed writes exists yet: no users, services, incidents or counters. */
export async function isDatabaseEmpty(): Promise<boolean> {
  const found = await Promise.all([
    UserModel.exists({}),
    ServiceModel.exists({}),
    IncidentModel.exists({}),
    CounterModel.exists({}),
  ]);
  return found.every((document) => document === null);
}

/** Deletes everything the seed writes. */
export async function clearDatabase(): Promise<void> {
  await Promise.all([
    UserModel.deleteMany({}),
    ServiceModel.deleteMany({}),
    IncidentModel.deleteMany({}),
    CounterModel.deleteMany({}),
  ]);
}

/**
 * Fills an empty database with the demo: an admin and a responder, six services, 38 resolved
 * incidents over the last 45 days, and two open ones (a SEV2 on Payments API, so the status
 * page shows an outage, and an unacknowledged SEV3 on Search API).
 */
export async function seedDemoData({
  adminPassword,
  responderPassword,
  bcryptRounds,
  now,
}: SeedOptions): Promise<SeedSummary> {
  const random = mulberry32(20261214);

  const createDemoUser = async (role: Role, password: string) =>
    UserModel.create({
      ...DEMO_USERS[role],
      role,
      passwordHash: await hash(password, bcryptRounds),
    });
  const admin = await createDemoUser('admin', adminPassword);
  const responder = await createDemoUser('responder', responderPassword);
  const people: Person[] = [admin, responder, responder]; // the responder handles most of them

  const services = await ServiceModel.insertMany(
    SERVICES.map((service) => ({ ...service, slug: toSlug(service.name), createdBy: admin._id })),
  );
  const serviceIds = new Map(services.map((service) => [service.name, service._id]));
  const serviceId = (name: string): Types.ObjectId => {
    const id = serviceIds.get(name);
    if (!id) throw new Error(`Unknown demo service: ${name}`);
    return id;
  };

  const history = Array.from({ length: RESOLVED_INCIDENTS }, () => {
    const daysAgo = between(random, 0.5, HISTORY_DAYS);
    return new Date(now.getTime() - daysAgo * DAY);
  })
    .sort((a, b) => a.getTime() - b.getTime())
    .map((startedAt) => resolvedIncident(random, startedAt, serviceIds, people));

  const outageStart = new Date(now.getTime() - 50 * MINUTE);
  const outageAcknowledged = new Date(outageStart.getTime() + 6 * MINUTE);
  const outageIdentified = new Date(outageStart.getTime() + 25 * MINUTE);
  const outage: IncidentPlan = {
    title: 'Checkout API returning 502s',
    severity: 'SEV2',
    status: 'identified',
    services: [serviceId('Payments API')],
    createdBy: responder,
    commander: responder,
    startedAt: outageStart,
    acknowledgedAt: outageAcknowledged,
    resolvedAt: null,
    timeline: [
      entry('declared', responder, outageStart),
      entry('acknowledged', responder, outageAcknowledged),
      entry('status_change', responder, outageIdentified, {
        from: 'investigating',
        to: 'identified',
        message: 'A bad config in the latest payment gateway release. Rolling it back now.',
        visibility: 'public',
      }),
      entry('note', responder, new Date(outageIdentified.getTime() + 2 * MINUTE), {
        message: 'Rollback started on the canary first.',
      }),
    ],
  };
  const slowSearchStart = new Date(now.getTime() - 15 * MINUTE);
  const slowSearch: IncidentPlan = {
    title: 'Search latency above 3 seconds',
    severity: 'SEV3',
    status: 'investigating',
    services: [serviceId('Search API')],
    createdBy: admin,
    commander: null,
    startedAt: slowSearchStart,
    acknowledgedAt: null,
    resolvedAt: null,
    timeline: [entry('declared', admin, slowSearchStart)],
  };

  // Numbers follow start time, like real declarations would.
  for (const plan of [...history, outage, slowSearch]) {
    await IncidentModel.create({
      number: await nextSequence('incident'),
      title: plan.title,
      severity: plan.severity,
      status: plan.status,
      services: plan.services,
      createdBy: plan.createdBy._id,
      commander: plan.commander?._id ?? null,
      startedAt: plan.startedAt,
      acknowledgedAt: plan.acknowledgedAt,
      resolvedAt: plan.resolvedAt,
      timeline: plan.timeline,
      // Every write after the declaration bumped the version once.
      version: plan.timeline.length - 1,
    });
  }

  return {
    users: 2,
    services: services.length,
    incidents: history.length + 2,
    openIncidents: 2,
  };
}
