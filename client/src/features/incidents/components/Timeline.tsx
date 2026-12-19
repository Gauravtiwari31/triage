import type { IncidentStatus, TimelineEntry } from '../../../api/incidents';
import { TimeAgo } from '../../../components/ui/TimeAgo';
import { formatOffset } from '../../../lib/format';
import { STATUS } from '../../../lib/labels';

function statusLabel(status: string | undefined): string {
  return STATUS[status as IncidentStatus]?.label ?? status ?? 'unknown';
}

/** What happened, as the end of a sentence that starts with the person's name. */
function describe(entry: TimelineEntry): string {
  switch (entry.type) {
    case 'declared':
      return 'declared the incident';
    case 'acknowledged':
      return 'acknowledged it';
    case 'status_change':
      return `moved it from ${statusLabel(entry.from)} to ${statusLabel(entry.to)}`;
    case 'severity_change':
      return `changed the severity from ${entry.from} to ${entry.to}`;
    case 'note':
      return 'added a note';
    case 'reopened':
      return 'reopened it';
  }
}

/**
 * The incident's log, newest first: in a live incident, the latest entry is the one people look
 * for. Each entry is stamped with how far into the incident it happened.
 */
export function Timeline({ entries, startedAt }: { entries: TimelineEntry[]; startedAt: string }) {
  const start = Date.parse(startedAt);
  return (
    <ol className="border-t border-line">
      {entries.toReversed().map((entry) => (
        <li
          key={entry.id}
          className="grid gap-x-5 border-b border-line py-3 sm:grid-cols-[7rem_minmax(0,1fr)]"
        >
          <p className="font-mono text-xs leading-5 text-muted">
            <span className="sr-only">Time into the incident: </span>
            {formatOffset(Date.parse(entry.at) - start)}
          </p>
          <div>
            <p>
              <span className="font-medium">{entry.authorName}</span> {describe(entry)}{' '}
              {entry.visibility === 'public' && (
                <span className="ml-1 rounded-xs border border-accent px-1 text-xs text-accent">
                  Public
                </span>
              )}{' '}
              <span className="text-xs text-muted">
                <TimeAgo iso={entry.at} />
              </span>
            </p>
            {entry.message && (
              <p className="mt-1 max-w-prose wrap-anywhere whitespace-pre-wrap">{entry.message}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
