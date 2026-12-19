import { Link } from 'react-router';
import type { IncidentSummary } from '../../../api/incidents';
import { SeverityTag } from '../../../components/ui/SeverityTag';
import { StatusMark } from '../../../components/ui/StatusMark';
import { TimeAgo } from '../../../components/ui/TimeAgo';
import { formatDuration, formatIncidentNumber } from '../../../lib/format';
import { useNow } from '../../../lib/useNow';

// Columns on a wide screen. Below that, each row stacks into two or three lines.
const COLUMNS = 'lg:grid lg:grid-cols-[3rem_5rem_minmax(0,1fr)_7.5rem_6rem_6rem] lg:gap-x-5';

/** Incidents one under the other, each linking to its page. */
export function IncidentRows({ incidents }: { incidents: IncidentSummary[] }) {
  const now = useNow();
  return (
    <div>
      {/* Only for the eye: every row says these words itself to a screen reader. */}
      <div
        aria-hidden="true"
        className={`hidden border-b border-ink pb-2 text-xs text-muted ${COLUMNS}`}
      >
        <span>Severity</span>
        <span>Number</span>
        <span>Incident</span>
        <span>Status</span>
        <span className="text-right">Started</span>
        <span className="text-right">Duration</span>
      </div>
      <ul className="border-t border-line lg:border-t-0">
        {incidents.map((incident) => (
          // The link covers the whole row (after:inset-0), so it is easy to hit on a phone.
          <li
            key={incident.id}
            className={`relative flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line py-3 hover:bg-wash lg:py-2.5 ${COLUMNS}`}
          >
            <SeverityTag severity={incident.severity} />
            <span className="font-mono text-xs text-muted">
              {formatIncidentNumber(incident.number)}
            </span>
            <div className="order-1 w-full min-w-0 lg:order-none">
              <Link
                to={`/incidents/${incident.id}`}
                className="font-medium wrap-anywhere after:absolute after:inset-0 hover:underline"
              >
                {incident.title}
              </Link>
              <p className="text-xs wrap-anywhere text-muted">
                {incident.services.map((service) => service.name).join(', ')}
              </p>
            </div>
            <span className="ml-auto lg:ml-0">
              <StatusMark status={incident.status} />
            </span>
            <span className="order-2 text-xs text-muted tabular-nums lg:order-none lg:text-right lg:text-sm">
              <span className="lg:sr-only">Started </span>
              <TimeAgo iso={incident.startedAt} />
            </span>
            <span className="order-2 text-xs text-muted tabular-nums lg:order-none lg:text-right lg:text-sm">
              <span className="lg:sr-only">{incident.resolvedAt ? 'Took ' : 'Open for '}</span>
              {formatDuration(
                (incident.resolvedAt ? Date.parse(incident.resolvedAt) : now) -
                  Date.parse(incident.startedAt),
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
