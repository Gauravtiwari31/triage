import { Link } from 'react-router';
import type { ListIncidentsParams } from '../../../api/incidents';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Skeleton } from '../../../components/ui/Skeleton';
import { IncidentRows } from '../../incidents/components/IncidentRows';
import { useIncidents } from '../../incidents/hooks/useIncidents';
import { toListSearch } from '../../incidents/list-params';
import { DashboardSection } from './DashboardSection';

/** The first few incidents for some filters, and a link to the list with those same filters. */
export function IncidentSection({
  title,
  linkText,
  empty,
  params,
}: {
  title: string;
  linkText: string;
  empty: string;
  params: ListIncidentsParams;
}) {
  const incidents = useIncidents(params);
  return (
    <DashboardSection
      title={title}
      count={incidents.data?.meta.total}
      action={
        <Link
          to={{ pathname: '/incidents', search: toListSearch(params).toString() }}
          className="text-accent underline-offset-2 hover:underline"
        >
          {linkText}
        </Link>
      }
    >
      {incidents.isPending && <Skeleton label={`Loading ${title.toLowerCase()}…`} lines={2} />}
      {incidents.isError && (
        <ErrorState
          error={incidents.error}
          onRetry={() => void incidents.refetch()}
          isRetrying={incidents.isFetching}
        />
      )}
      {incidents.data &&
        (incidents.data.data.length > 0 ? (
          <IncidentRows incidents={incidents.data.data} />
        ) : (
          <EmptyState title={empty} />
        ))}
    </DashboardSection>
  );
}
