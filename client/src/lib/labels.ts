import type { IncidentStatus, Severity } from '../api/incidents';
import type { ServiceTier } from '../api/services';
import type { ServiceStatus } from '../api/status';

// How the API's codes look on screen. Colour is never the only signal: every badge has its text.

interface Look {
  label: string;
  /** Badge colours: a light background with dark text, so the text stays readable. */
  badge: string;
  /** The small dot next to it. */
  dot: string;
}

export const SEVERITY: Record<Severity, Look & { meaning: string }> = {
  SEV1: {
    label: 'SEV1',
    meaning: 'Critical: customers can’t use the product',
    badge: 'bg-red-100 text-red-900',
    dot: 'bg-red-600',
  },
  SEV2: {
    label: 'SEV2',
    meaning: 'Major: many customers are affected',
    badge: 'bg-orange-100 text-orange-900',
    dot: 'bg-orange-500',
  },
  SEV3: {
    label: 'SEV3',
    meaning: 'Minor: slow or partly broken',
    badge: 'bg-amber-100 text-amber-900',
    dot: 'bg-amber-400',
  },
  SEV4: {
    label: 'SEV4',
    meaning: 'Internal: never shown on the status page',
    badge: 'bg-slate-200 text-slate-800',
    dot: 'bg-slate-400',
  },
};

export const STATUS: Record<IncidentStatus, Look> = {
  investigating: {
    label: 'Investigating',
    badge: 'bg-red-100 text-red-900',
    dot: 'bg-red-600',
  },
  identified: {
    label: 'Identified',
    badge: 'bg-orange-100 text-orange-900',
    dot: 'bg-orange-500',
  },
  monitoring: { label: 'Monitoring', badge: 'bg-blue-100 text-blue-900', dot: 'bg-blue-600' },
  resolved: { label: 'Resolved', badge: 'bg-green-100 text-green-900', dot: 'bg-green-600' },
};

export const SERVICE_STATUS: Record<ServiceStatus, Look> = {
  operational: {
    label: 'Operational',
    badge: 'bg-green-100 text-green-900',
    dot: 'bg-green-600',
  },
  degraded_performance: {
    label: 'Degraded performance',
    badge: 'bg-amber-100 text-amber-900',
    dot: 'bg-amber-400',
  },
  partial_outage: {
    label: 'Partial outage',
    badge: 'bg-orange-100 text-orange-900',
    dot: 'bg-orange-500',
  },
  major_outage: { label: 'Major outage', badge: 'bg-red-100 text-red-900', dot: 'bg-red-600' },
};

export const TIER_LABEL: Record<ServiceTier, string> = {
  critical: 'Critical',
  high: 'High',
  standard: 'Standard',
};
