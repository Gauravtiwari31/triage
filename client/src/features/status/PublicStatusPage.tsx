import { Link } from 'react-router';
import type { ServiceStatus, StatusPage } from '../../api/status';
import { ErrorState } from '../../components/ui/ErrorState';
import { ServiceStatusMark } from '../../components/ui/ServiceStatusMark';
import { Skeleton } from '../../components/ui/Skeleton';
import { StatusMark } from '../../components/ui/StatusMark';
import { TimeAgo } from '../../components/ui/TimeAgo';
import { Wordmark } from '../../components/ui/Wordmark';
import { cn } from '../../lib/cn';
import { STATUS } from '../../lib/labels';
import { usePageTitle } from '../../lib/usePageTitle';
import { useStatusPage } from './hooks/useStatusPage';

const BANNER: Record<ServiceStatus, { headline: string; className: string }> = {
  operational: { headline: 'All systems operational', className: 'bg-ok text-white' },
  degraded_performance: {
    headline: 'Degraded performance',
    className: 'bg-sev3 text-ink',
  },
  partial_outage: { headline: 'Partial outage', className: 'bg-sev2 text-white' },
  major_outage: { headline: 'Major outage', className: 'bg-sev1 text-white' },
};

/** What customers see. Needs no account, and shows only what the API marks as public. */
export function PublicStatusPage() {
  usePageTitle('Service status');
  const status = useStatusPage();

  return (
    <div className="min-h-screen">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Wordmark />
          <Link to="/" className="text-white/70 hover:text-white focus-visible:outline-white">
            Team sign-in
          </Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6">
        <h1 className="text-xl font-semibold">Service status</h1>
        {status.isPending && <Skeleton label="Loading the current status…" />}
        {status.isError && (
          // With older data still on screen, this says why it isn't being updated.
          <ErrorState
            error={status.error}
            onRetry={() => void status.refetch()}
            isRetrying={status.isFetching}
          />
        )}
        {status.data && <StatusDetails page={status.data} isStale={status.isError} />}
      </main>
    </div>
  );
}

function StatusDetails({ page, isStale }: { page: StatusPage; isStale: boolean }) {
  const banner = BANNER[page.overall];
  return (
    <>
      <div>
        <p
          className={cn(
            'rounded-sm px-5 py-5 text-xl font-semibold',
            isStale ? 'bg-line' : banner.className,
          )}
        >
          {isStale ? `Last known: ${banner.headline.toLowerCase()}` : banner.headline}
        </p>
        <p className="mt-2 text-muted">
          Updated <TimeAgo iso={page.generatedAt} />. Refreshes every minute.
        </p>
      </div>

      {page.activeIncidents.length > 0 && (
        <section aria-labelledby="active-incidents">
          <h2 id="active-incidents" className="mb-3 text-base font-semibold">
            Active incidents
          </h2>
          {page.activeIncidents.map((incident) => (
            <article key={incident.number} className="border-t border-line py-5">
              <h3 className="text-base font-medium wrap-anywhere">{incident.title}</h3>
              <p className="mt-1 text-muted">
                Affects {incident.services.join(', ')} · Started{' '}
                <TimeAgo iso={incident.startedAt} />
              </p>
              <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                <ServiceStatusMark status={incident.impact} />
                <StatusMark status={incident.status} />
              </p>
              {incident.updates.length === 0 ? (
                <p className="mt-4">We’re looking into it. The first update will appear here.</p>
              ) : (
                <ol className="mt-4 flex flex-col gap-3">
                  {incident.updates.map((update) => (
                    <li
                      key={update.at}
                      className="grid gap-x-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline"
                    >
                      <p className="max-w-prose wrap-anywhere whitespace-pre-wrap">
                        <span className="font-medium">{STATUS[update.status].label}:</span>{' '}
                        {update.message}
                      </p>
                      <p className="text-xs text-muted tabular-nums">
                        <TimeAgo iso={update.at} />
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </article>
          ))}
        </section>
      )}

      <section aria-labelledby="services">
        <h2 id="services" className="mb-3 text-base font-semibold">
          Services
        </h2>
        {page.services.length === 0 ? (
          <p className="text-muted">No services are listed yet.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {page.services.map((service) => (
              <li key={service.name} className="flex items-center justify-between gap-4 py-3">
                <span className="font-medium wrap-anywhere">{service.name}</span>
                <ServiceStatusMark status={service.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
