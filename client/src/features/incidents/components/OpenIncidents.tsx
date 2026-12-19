import { Link } from 'react-router';
import { INCIDENT_STATUSES, type ListIncidentsParams } from '../../../api/incidents';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useIncidents } from '../hooks/useIncidents';
import { DEFAULT_LIST_PARAMS, toListSearch } from '../list-params';
import { IncidentRows } from './IncidentRows';

const OPEN: ListIncidentsParams = {
  ...DEFAULT_LIST_PARAMS,
  status: INCIDENT_STATUSES.filter((status) => status !== 'resolved'),
  sort: 'severity',
  limit: 5,
};

/** What needs attention now: the worst open incidents, and a link to the rest. */
export function OpenIncidents() {
  const open = useIncidents(OPEN);

  return (
    <section aria-labelledby="open-incidents" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="open-incidents" className="text-lg font-semibold tracking-tight">
          Open incidents{open.data && ` (${open.data.meta.total})`}
        </h2>
        <Link
          to={{ pathname: '/incidents', search: toListSearch(OPEN).toString() }}
          className="text-sm underline"
        >
          See all open incidents
        </Link>
      </div>
      {open.isPending && <Skeleton label="Loading open incidents…" lines={2} />}
      {open.isError && (
        <ErrorState
          error={open.error}
          onRetry={() => void open.refetch()}
          isRetrying={open.isFetching}
        />
      )}
      {open.data &&
        (open.data.data.length > 0 ? (
          <IncidentRows incidents={open.data.data} />
        ) : (
          <EmptyState title="Nothing is broken right now" />
        ))}
    </section>
  );
}
