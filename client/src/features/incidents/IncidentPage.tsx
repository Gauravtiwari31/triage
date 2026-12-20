import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError, toApiError } from '../../api/http';
import type { Incident } from '../../api/incidents';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { ErrorState } from '../../components/ui/ErrorState';
import { SeverityTag } from '../../components/ui/SeverityTag';
import { Skeleton } from '../../components/ui/Skeleton';
import { StatusMark } from '../../components/ui/StatusMark';
import { TimeAgo } from '../../components/ui/TimeAgo';
import { useToast } from '../../components/ui/toast-context';
import { formatDateTime, formatDuration, formatIncidentNumber } from '../../lib/format';
import { useNow } from '../../lib/useNow';
import { usePageTitle } from '../../lib/usePageTitle';
import { ChangeStatusDialog } from './components/ChangeStatusDialog';
import { EditIncidentDialog } from './components/EditIncidentDialog';
import { NoteForm } from './components/NoteForm';
import { Timeline } from './components/Timeline';
import { useAcknowledge, useIncident } from './hooks/useIncident';

export function IncidentPage() {
  const { id = '' } = useParams();
  const incident = useIncident(id);
  usePageTitle(incident.data ? formatIncidentNumber(incident.data.number) : 'Incident');

  if (incident.data) {
    return <IncidentDetails incident={incident.data} />;
  }
  if (incident.isPending) {
    return <Skeleton label="Loading the incident…" lines={5} />;
  }
  const { error } = incident;
  if (error instanceof ApiError && (error.status === 404 || error.code === 'INVALID_ID')) {
    return (
      <EmptyState title="Incident not found">
        It may have been deleted.{' '}
        <Link to="/" className="underline">
          Back to the dashboard
        </Link>
      </EmptyState>
    );
  }
  return (
    <ErrorState
      error={error}
      onRetry={() => void incident.refetch()}
      isRetrying={incident.isFetching}
    />
  );
}

function IncidentDetails({ incident }: { incident: Incident }) {
  const acknowledge = useAcknowledge(incident.id);
  const showToast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const isOpen = incident.status !== 'resolved';

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SeverityTag severity={incident.severity} />
          <span className="font-mono text-muted">{formatIncidentNumber(incident.number)}</span>
          <StatusMark status={incident.status} />
        </p>
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 flex-1 basis-80">
            <h1 className="text-2xl font-semibold wrap-anywhere">{incident.title}</h1>
            <p className="mt-1 text-muted">
              Affects {incident.services.map((service) => service.name).join(', ')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isOpen && !incident.acknowledgedAt && (
              <Button
                onClick={() =>
                  acknowledge.mutate(undefined, { onSuccess: () => showToast('Acknowledged') })
                }
                isPending={acknowledge.isPending}
                pendingLabel="Acknowledging…"
              >
                Acknowledge
              </Button>
            )}
            {/* Shown on a resolved incident too: reopening it is a status change. */}
            <Button variant="secondary" onClick={() => setIsChangingStatus(true)}>
              Change status
            </Button>
            <Button variant="secondary" onClick={() => setIsEditing(true)}>
              Edit
            </Button>
          </div>
        </div>
        {acknowledge.error && <ErrorAlert error={toApiError(acknowledge.error)} />}
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-14">
        <div className="flex min-w-0 flex-col gap-8">
          {incident.description && (
            <section aria-labelledby="description">
              <h2 id="description" className="text-base font-semibold">
                Description
              </h2>
              <p className="mt-2 max-w-prose wrap-anywhere whitespace-pre-wrap">
                {incident.description}
              </p>
            </section>
          )}
          <section aria-labelledby="timeline" className="flex flex-col gap-5">
            <h2 id="timeline" className="text-base font-semibold">
              Timeline
            </h2>
            <NoteForm incidentId={incident.id} />
            <Timeline entries={incident.timeline} startedAt={incident.startedAt} />
          </section>
        </div>
        <Facts incident={incident} />
      </div>

      {isEditing && <EditIncidentDialog incident={incident} onClose={() => setIsEditing(false)} />}
      {isChangingStatus && (
        <ChangeStatusDialog incident={incident} onClose={() => setIsChangingStatus(false)} />
      )}
    </div>
  );
}

/** The times the dashboard measures, and who is involved. */
function Facts({ incident }: { incident: Incident }) {
  const now = useNow();
  const started = Date.parse(incident.startedAt);
  const sinceStart = (iso: string) => formatDuration(Date.parse(iso) - started);

  return (
    <aside aria-label="Key facts">
      <dl className="divide-y divide-line border-y border-line">
        <Fact term="Duration">
          {incident.resolvedAt
            ? `Resolved in ${sinceStart(incident.resolvedAt)}`
            : `Open for ${formatDuration(now - started)}`}
        </Fact>
        <Fact term="Started">
          {formatDateTime(incident.startedAt)} (<TimeAgo iso={incident.startedAt} />)
        </Fact>
        <Fact term="Acknowledged">
          {incident.acknowledgedAt ? `After ${sinceStart(incident.acknowledgedAt)}` : 'Not yet'}
        </Fact>
        <Fact term="Commander">{incident.commander?.name ?? 'Nobody yet'}</Fact>
        <Fact term="Declared by">{incident.createdBy?.name ?? 'A deleted account'}</Fact>
        {incident.reopenCount > 0 && (
          <Fact term="Reopened">
            {incident.reopenCount === 1 ? 'Once' : `${incident.reopenCount} times`}
          </Fact>
        )}
      </dl>
    </aside>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="py-2.5">
      <dt className="text-xs text-muted">{term}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}
