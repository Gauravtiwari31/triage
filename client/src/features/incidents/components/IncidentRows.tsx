import { Link } from 'react-router';
import type { IncidentSummary } from '../../../api/incidents';
import { Badge } from '../../../components/ui/Badge';
import { TimeAgo } from '../../../components/ui/TimeAgo';
import { formatDuration, formatIncidentNumber } from '../../../lib/format';
import { SEVERITY, STATUS } from '../../../lib/labels';

/** Incidents one under the other, each linking to its page. */
export function IncidentRows({ incidents }: { incidents: IncidentSummary[] }) {
  return (
    <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {incidents.map((incident) => (
        // The link covers the whole row (after:inset-0), so it is easy to hit on a phone.
        <li
          key={incident.id}
          className="relative flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 hover:bg-slate-50"
        >
          <div className="min-w-0 flex-1 basis-64">
            <p className="wrap-anywhere">
              <span className="mr-2 font-mono text-sm text-slate-600">
                {formatIncidentNumber(incident.number)}
              </span>{' '}
              <Link
                to={`/incidents/${incident.id}`}
                className="font-medium after:absolute after:inset-0 hover:underline"
              >
                {incident.title}
              </Link>
            </p>
            <p className="mt-1 text-xs wrap-anywhere text-slate-600">
              {incident.services.map((service) => service.name).join(', ')}
            </p>
          </div>
          <div className="flex gap-2 sm:w-52">
            <Badge look={SEVERITY[incident.severity]} />
            <Badge look={STATUS[incident.status]} />
          </div>
          <p className="text-xs text-slate-600 sm:w-40 sm:text-right">
            Started <TimeAgo iso={incident.startedAt} />
            {incident.resolvedAt && (
              <span className="block">
                Resolved in{' '}
                {formatDuration(Date.parse(incident.resolvedAt) - Date.parse(incident.startedAt))}
              </span>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
