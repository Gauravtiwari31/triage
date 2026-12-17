import type { IncidentStatus, TimelineEntry } from '../../../api/incidents';
import { TimeAgo } from '../../../components/ui/TimeAgo';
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

/** Newest first: in a live incident, the latest entry is the one people look for. */
export function Timeline({ entries }: { entries: TimelineEntry[] }) {
  return (
    <ol className="flex flex-col gap-5 border-l-2 border-slate-200 pl-5">
      {entries.toReversed().map((entry) => (
        <li key={entry.id} className="relative text-sm">
          <span
            aria-hidden="true"
            className="absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full border-2 border-slate-50 bg-slate-400"
          />
          <p>
            <span className="font-medium">{entry.authorName}</span> {describe(entry)}{' '}
            {entry.visibility === 'public' && (
              <span className="ml-1 rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-900">
                Public
              </span>
            )}
          </p>
          {entry.message && (
            <p className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-2 wrap-anywhere whitespace-pre-wrap">
              {entry.message}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500">
            <TimeAgo iso={entry.at} />
          </p>
        </li>
      ))}
    </ol>
  );
}
