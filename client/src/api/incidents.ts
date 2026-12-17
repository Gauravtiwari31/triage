import { http, type ApiData } from './http';
import type { ServiceTier } from './services';

export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'] as const;
export type Severity = (typeof SEVERITIES)[number];

export type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';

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

export interface Incident {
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
  timeline: TimelineEntry[];
  /** Goes up with every write. Send the one you saw as `expectedVersion` to change the incident. */
  version: number;
  createdAt: string;
  updatedAt: string;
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

export async function addNote(id: string, message: string): Promise<TimelineEntry> {
  const response = await http.post<ApiData<TimelineEntry>>(`/incidents/${id}/notes`, { message });
  return response.data.data;
}
