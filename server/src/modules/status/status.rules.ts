import type { Severity, Status } from '../incidents/incident.model.js';
import type { OpenIncident } from '../incidents/incidents.service.js';

// What the public status page says, worked out from the open incidents. Nobody sets a service's
// status by hand, so the page can't disagree with the incidents. Pure: no database, no clock.
// The rules are in docs/REQUIREMENTS.md §6 ("Status page derivation").

/** From best to worst: the order decides which one wins. */
const SERVICE_STATUSES = [
  'operational',
  'degraded_performance',
  'partial_outage',
  'major_outage',
] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

/** What an open incident does to the services it lists. SEV4 is internal and never shows. */
const IMPACT: Record<Severity, ServiceStatus | null> = {
  SEV1: 'major_outage',
  SEV2: 'partial_outage',
  SEV3: 'degraded_performance',
  SEV4: null,
};

export interface StatusPageDto {
  overall: ServiceStatus;
  services: { name: string; status: ServiceStatus }[];
  activeIncidents: {
    number: number;
    title: string;
    status: Status;
    impact: ServiceStatus;
    services: string[];
    startedAt: string;
    /** Newest first. */
    updates: { status: string; message: string; at: string }[];
  }[];
  generatedAt: string;
}

const rank = (status: ServiceStatus) => SERVICE_STATUSES.indexOf(status);

export function worstOf(statuses: ServiceStatus[]): ServiceStatus {
  return statuses.reduce<ServiceStatus>(
    (worst, status) => (rank(status) > rank(worst) ? status : worst),
    'operational',
  );
}

/** `services` are the ones that aren't archived, in the order the page lists them. */
export function buildStatusPage(
  services: { id: string; name: string }[],
  openIncidents: OpenIncident[],
  now: Date,
): StatusPageDto {
  const active = openIncidents
    .flatMap((incident) => {
      const impact = IMPACT[incident.severity];
      const affected = services.filter((service) => incident.serviceIds.includes(service.id));
      // With every service it lists archived, an incident has nothing left to show the public.
      return impact && affected.length > 0 ? [{ incident, impact, affected }] : [];
    })
    .sort(
      (a, b) =>
        rank(b.impact) - rank(a.impact) ||
        b.incident.startedAt.getTime() - a.incident.startedAt.getTime(),
    );

  const rows = services.map((service) => ({
    name: service.name,
    status: worstOf(
      active.filter(({ affected }) => affected.includes(service)).map(({ impact }) => impact),
    ),
  }));

  return {
    overall: worstOf(rows.map((row) => row.status)),
    services: rows,
    // Field by field on purpose: anything added to an incident later stays private by default.
    activeIncidents: active.map(({ incident, impact, affected }) => ({
      number: incident.number,
      title: incident.title,
      status: incident.status,
      impact,
      services: affected.map((service) => service.name),
      startedAt: incident.startedAt.toISOString(),
      updates: incident.publicUpdates
        .toSorted((a, b) => b.at.getTime() - a.at.getTime())
        .map(({ status, message, at }) => ({ status, message, at: at.toISOString() })),
    })),
    generatedAt: now.toISOString(),
  };
}
