import { useSearchParams } from 'react-router';
import type { ListIncidentsParams } from '../../api/incidents';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Pagination } from '../../components/ui/Pagination';
import { Skeleton } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { usePageTitle } from '../../lib/usePageTitle';
import { IncidentFilters } from './components/IncidentFilters';
import { IncidentRows } from './components/IncidentRows';
import { useIncidents } from './hooks/useIncidents';
import { DEFAULT_LIST_PARAMS, hasFilters, readListParams, toListSearch } from './list-params';

/** Every incident. The filters live in the address: copy it, and a teammate sees the same list. */
export function IncidentsPage() {
  usePageTitle('Incidents');
  const [searchParams, setSearchParams] = useSearchParams();
  const params = readListParams(searchParams);
  const incidents = useIncidents(params);

  const go = (next: ListIncidentsParams) => setSearchParams(toListSearch(next));
  // A new filter or order starts from its first page.
  const change = (changes: Partial<ListIncidentsParams>) => go({ ...params, page: 1, ...changes });
  const clear = () => go({ ...DEFAULT_LIST_PARAMS, sort: params.sort });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Incidents</h1>
        <p className="mt-1 text-slate-600">
          Everything that broke, and what is still being worked on.
        </p>
      </header>

      <IncidentFilters params={params} onChange={change} onClear={clear} />

      {incidents.isPending && <Skeleton label="Loading incidents…" lines={6} />}
      {incidents.isError && (
        <ErrorState
          error={incidents.error}
          onRetry={() => void incidents.refetch()}
          isRetrying={incidents.isFetching}
        />
      )}
      {incidents.data && (
        <section
          aria-label="Results"
          aria-busy={incidents.isPlaceholderData}
          className={cn('flex flex-col gap-4', incidents.isPlaceholderData && 'opacity-60')}
        >
          <p role="status" className="text-sm text-slate-600">
            {incidents.data.meta.total === 1
              ? '1 incident'
              : `${incidents.data.meta.total} incidents`}
          </p>
          {incidents.data.data.length > 0 ? (
            <>
              <IncidentRows incidents={incidents.data.data} />
              <Pagination
                page={params.page}
                totalPages={incidents.data.meta.totalPages}
                onChange={(page) => go({ ...params, page })}
              />
            </>
          ) : (
            <NothingHere
              params={params}
              total={incidents.data.meta.total}
              onFirstPage={() => go({ ...params, page: 1 })}
            />
          )}
        </section>
      )}
    </div>
  );
}

/** Three different reasons for an empty page, each with its own way out. */
function NothingHere({
  params,
  total,
  onFirstPage,
}: {
  params: ListIncidentsParams;
  total: number;
  onFirstPage: () => void;
}) {
  if (total > 0) {
    return (
      <EmptyState title="There is no such page">
        <Button variant="secondary" onClick={onFirstPage}>
          Go to the first page
        </Button>
      </EmptyState>
    );
  }
  if (hasFilters(params)) {
    return (
      <EmptyState title="No incidents match these filters">
        Try fewer filters, or other words.
      </EmptyState>
    );
  }
  return (
    <EmptyState title="No incidents yet">
      When something breaks, use “Declare incident” at the top.
    </EmptyState>
  );
}
