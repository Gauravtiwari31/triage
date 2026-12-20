import { http, type ApiData, type ApiPage } from './http';
import type { ServiceTier } from './services';

export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = ['investigating', 'identified', 'monitoring', 'resolved'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** A leading `-` is descending. */
export const INCIDENT_SORTS = [
  '-startedAt',
  'startedAt',
  'severity',
  '-severity',
  'number',
  '-number',
] as const;
export type IncidentSort = (typeof INCIDENT_SORTS)[number];

export interface UserRef {
  id: string;
  name: string;
}

export interface TimelineEntry {
  id: string;
  type: 'declared' | 'acknowledged' | 'status_change' | 'severity_change' | 'note' | 'reopened';
  from?: string;
  to?: string;
  message?: string;
  visibility: 'public' | 'internal';
  authorId: string;
  authorName: string;
  at: string;
}

/** An incident in a list: everything but its timeline. */
export interface IncidentSummary {
  id: string;
  number: number;
  title: string;
  description: string;
  severity: Severity;
  status: IncidentStatus;
  services: { id: string; name: string; tier: ServiceTier; isArchived: boolean }[];
  commander: UserRef | null;
  createdBy: UserRef | null;
  startedAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  reopenCount: number;
  /** Goes up with every write. Send the one you saw as `expectedVersion` to change the incident. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Incident extends IncidentSummary {
  timeline: TimelineEntry[];
}

/** An empty list or an empty string means "don't filter by this". */
export interface ListIncidentsParams {
  status: IncidentStatus[];
  severity: Severity[];
  /** A service id. */
  service: string;
  /** Text to find in titles, or an incident number such as INC-42. */
  q: string;
  sort: IncidentSort;
  page: number;
  limit: number;
}

export interface DeclareIncidentInput {
  title: string;
  severity: Severity;
  services: string[];
  startedAt?: string;
  description?: string;
}

export interface EditIncidentInput {
  expectedVersion: number;
  title?: string;
  description?: string;
  severity?: Severity;
}

export interface TransitionIncidentInput {
  expectedVersion: number;
  to: IncidentStatus;
  /** 3–2000 characters. Public: it becomes the update on the status page. */
  message: string;
}

export async function listIncidents(
  params: ListIncidentsParams,
): Promise<ApiPage<IncidentSummary>> {
  const { status, severity, service, q, ...paging } = params;
  const response = await http.get<ApiPage<IncidentSummary>>('/incidents', {
    params: {
      ...paging,
      ...(status.length > 0 && { status: status.join(',') }),
      ...(severity.length > 0 && { severity: severity.join(',') }),
      ...(service && { service }),
      ...(q && { q }),
    },
  });
  return response.data;
}

export async function getIncident(id: string): Promise<Incident> {
  const response = await http.get<ApiData<Incident>>(`/incidents/${id}`);
  return response.data.data;
}

export async function declareIncident(input: DeclareIncidentInput): Promise<Incident> {
  const response = await http.post<ApiData<Incident>>('/incidents', input);
  return response.data.data;
}

export async function editIncident(id: string, input: EditIncidentInput): Promise<Incident> {
  const response = await http.patch<ApiData<Incident>>(`/incidents/${id}`, input);
  return response.data.data;
}

export async function acknowledgeIncident(id: string): Promise<Incident> {
  const response = await http.post<ApiData<Incident>>(`/incidents/${id}/acknowledge`);
  return response.data.data;
}

export async function transitionIncident(
  id: string,
  input: TransitionIncidentInput,
): Promise<Incident> {
  const response = await http.post<ApiData<Incident>>(`/incidents/${id}/transitions`, input);
  return response.data.data;
}

export async function addNote(id: string, message: string): Promise<TimelineEntry> {
  const response = await http.post<ApiData<TimelineEntry>>(`/incidents/${id}/notes`, { message });
  return response.data.data;
}
