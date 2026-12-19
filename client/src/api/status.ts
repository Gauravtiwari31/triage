import { http, type ApiData } from './http';
import type { IncidentStatus } from './incidents';

export type ServiceStatus =
  'operational' | 'degraded_performance' | 'partial_outage' | 'major_outage';

export interface StatusPage {
  overall: ServiceStatus;
  services: { name: string; status: ServiceStatus }[];
  activeIncidents: {
    number: number;
    title: string;
    status: IncidentStatus;
    impact: ServiceStatus;
    services: string[];
    startedAt: string;
    /** Newest first. */
    updates: { status: IncidentStatus; message: string; at: string }[];
  }[];
  generatedAt: string;
}

export async function getStatusPage(): Promise<StatusPage> {
  const response = await http.get<ApiData<StatusPage>>('/public/status');
  return response.data.data;
}
