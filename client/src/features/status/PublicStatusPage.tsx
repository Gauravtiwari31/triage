import { Link } from 'react-router';
import type { ServiceStatus, StatusPage } from '../../api/status';
import { Badge } from '../../components/ui/Badge';
import { ErrorState } from '../../components/ui/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';
import { TimeAgo } from '../../components/ui/TimeAgo';
import { cn } from '../../lib/cn';
import { SERVICE_STATUS, STATUS } from '../../lib/labels';
import { usePageTitle } from '../../lib/usePageTitle';
import { useStatusPage } from './hooks/useStatusPage';

const BANNER: Record<ServiceStatus, { headline: string; className: string }> = {
  operational: { headline: 'All systems operational', className: 'bg-green-700 text-white' },
  degraded_performance: {
    headline: 'Degraded performance',
    className: 'bg-amber-300 text-amber-950',
  },
  partial_outage: { headline: 'Partial outage', className: 'bg-orange-300 text-orange-950' },
  major_outage: { headline: 'Major outage', className: 'bg-red-700 text-white' },
};

/** What customers see. Needs no account, and shows only what the API marks as public. */
export function PublicStatusPage() {
  usePageTitle('Service status');
  const status = useStatusPage();

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 px-4 py-10">
      <header className="flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Service status</h1>
        <Link to="/" className="text-sm text-slate-600 underline hover:text-slate-900">
          Team sign-in
        </Link>
      </header>
      <main className="flex flex-col gap-8">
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
            'rounded-xl px-5 py-4 text-lg font-semibold',
            isStale ? 'bg-slate-200' : banner.className,
          )}
        >
          {isStale ? `Last known: ${banner.headline.toLowerCase()}` : banner.headline}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Updated <TimeAgo iso={page.generatedAt} />. Refreshes every minute.
        </p>
      </div>

      {page.activeIncidents.length > 0 && (
        <section aria-labelledby="active-incidents" className="flex flex-col gap-4">
          <h2 id="active-incidents" className="text-lg font-semibold tracking-tight">
            Active incidents
          </h2>
          {page.activeIncidents.map((incident) => (
            <article
              key={incident.number}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge look={SERVICE_STATUS[incident.impact]} />
                <Badge look={STATUS[incident.status]} />
              </div>
              <h3 className="mt-2 font-semibold wrap-anywhere">{incident.title}</h3>
              <p className="mt-1 text-sm text-slate-600">
                Affects {incident.services.join(', ')} · Started{' '}
                <TimeAgo iso={incident.startedAt} />
              </p>
              {incident.updates.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">
                  We’re looking into it. The first update will appear here.
                </p>
              ) : (
                <ol className="mt-4 flex flex-col gap-3 border-l-2 border-slate-200 pl-4">
                  {incident.updates.map((update) => (
                    <li key={update.at} className="text-sm">
                      <p className="wrap-anywhere whitespace-pre-wrap">
                        <span className="font-medium">{STATUS[update.status].label}:</span>{' '}
                        {update.message}
                      </p>
                      <p className="text-xs text-slate-500">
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

      <section aria-labelledby="services" className="flex flex-col gap-4">
        <h2 id="services" className="text-lg font-semibold tracking-tight">
          Services
        </h2>
        {page.services.length === 0 ? (
          <p className="text-sm text-slate-600">No services are listed yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {page.services.map((service) => (
              <li
                key={service.name}
                className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
              >
                <span className="font-medium wrap-anywhere">{service.name}</span>
                <Badge look={SERVICE_STATUS[service.status]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
