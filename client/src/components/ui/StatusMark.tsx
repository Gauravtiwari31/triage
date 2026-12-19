import type { IncidentStatus } from '../../api/incidents';
import { cn } from '../../lib/cn';
import { STATUS } from '../../lib/labels';

// A circle drawn with a stroke as wide as its own radius is a pie: the dash is the filled part.
const PIE_RADIUS = 2;
const PIE_LENGTH = 2 * Math.PI * PIE_RADIUS;

/** Where the incident is on its way to being resolved: a circle that fills up, and the word. */
export function StatusMark({ status }: { status: IncidentStatus }) {
  const { label, progress, color } = STATUS[status];
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <svg
        aria-hidden="true"
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        className={cn('size-3.5 shrink-0 self-center', color)}
      >
        {progress === 1 ? (
          <>
            <circle cx="7" cy="7" r="7" fill="currentColor" stroke="none" />
            <path d="m4 7.2 2 2 4-4.4" stroke="white" strokeWidth="1.6" />
          </>
        ) : (
          <>
            <circle cx="7" cy="7" r="6.1" strokeWidth="1.8" />
            <circle
              cx="7"
              cy="7"
              r={PIE_RADIUS}
              strokeWidth={PIE_RADIUS * 2}
              strokeDasharray={`${PIE_LENGTH * progress} ${PIE_LENGTH}`}
              transform="rotate(-90 7 7)"
            />
          </>
        )}
      </svg>
      {label}
    </span>
  );
}
