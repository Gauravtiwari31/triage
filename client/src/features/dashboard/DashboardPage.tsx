import { INCIDENT_STATUSES, type ListIncidentsParams } from '../../api/incidents';
import { PageHeader } from '../../components/ui/PageHeader';
import { usePageTitle } from '../../lib/usePageTitle';
import { DEFAULT_LIST_PARAMS } from '../incidents/list-params';
import { ApiStatus } from './components/ApiStatus';
import { IncidentSection } from './components/IncidentSection';
import { ServiceHealth } from './components/ServiceHealth';

/** Worst first: what needs attention now. */
const OPEN: ListIncidentsParams = {
  ...DEFAULT_LIST_PARAMS,
  status: INCIDENT_STATUSES.filter((status) => status !== 'resolved'),
  sort: 'severity',
  limit: 5,
};

const RESOLVED: ListIncidentsParams = { ...DEFAULT_LIST_PARAMS, status: ['resolved'], limit: 5 };

export function DashboardPage() {
  usePageTitle('Dashboard');
  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Dashboard">
        <ApiStatus />
      </PageHeader>
      <IncidentSection
        title="Open incidents"
        linkText="All open incidents"
        empty="Nothing is broken right now"
        params={OPEN}
      />
      <ServiceHealth />
      <IncidentSection
        title="Resolved incidents"
        linkText="All resolved incidents"
        empty="Nothing has been resolved yet"
        params={RESOLVED}
      />
    </div>
  );
}
