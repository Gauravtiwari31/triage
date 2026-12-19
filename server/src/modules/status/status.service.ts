import { clock } from '../../lib/clock.js';
import { findOpenIncidents } from '../incidents/incidents.service.js';
import { listServices } from '../services/services.service.js';
import { buildStatusPage, type StatusPageDto } from './status.rules.js';

export async function getStatusPage(): Promise<StatusPageDto> {
  const [services, openIncidents] = await Promise.all([
    listServices({ includeArchived: false }),
    findOpenIncidents(),
  ]);
  return buildStatusPage(services, openIncidents, clock.now());
}
