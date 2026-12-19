import type { IncidentStatus, Severity } from '../api/incidents';
import type { ServiceTier } from '../api/services';
import type { ServiceStatus } from '../api/status';

// How the API's codes look on screen. Colour is never the only signal: each has its text.

export const SEVERITY: Record<Severity, { label: string; meaning: string; tag: string }> = {
  SEV1: {
    label: 'SEV1',
    meaning: 'Critical: customers can’t use the product',
    tag: 'bg-sev1 text-white',
  },
  SEV2: {
    label: 'SEV2',
    meaning: 'Major: many customers are affected',
    tag: 'bg-sev2 text-white',
  },
  SEV3: { label: 'SEV3', meaning: 'Minor: slow or partly broken', tag: 'bg-sev3 text-ink' },
  SEV4: {
    label: 'SEV4',
    meaning: 'Internal: never shown on the status page',
    tag: 'bg-white text-ink ring-1 ring-sev4 ring-inset',
  },
};

/** `progress` is how full the circle next to the status is: it fills up until the incident ends. */
export const STATUS: Record<IncidentStatus, { label: string; progress: number; color: string }> = {
  investigating: { label: 'Investigating', progress: 0, color: 'text-sev1' },
  identified: { label: 'Identified', progress: 0.33, color: 'text-sev2' },
  monitoring: { label: 'Monitoring', progress: 0.66, color: 'text-accent' },
  resolved: { label: 'Resolved', progress: 1, color: 'text-ok' },
};

export const SERVICE_STATUS: Record<ServiceStatus, { label: string; dot: string }> = {
  operational: { label: 'Operational', dot: 'bg-ok' },
  degraded_performance: { label: 'Degraded performance', dot: 'bg-sev3' },
  partial_outage: { label: 'Partial outage', dot: 'bg-sev2' },
  major_outage: { label: 'Major outage', dot: 'bg-sev1' },
};

export const TIER_LABEL: Record<ServiceTier, string> = {
  critical: 'Critical',
  high: 'High',
  standard: 'Standard',
};
