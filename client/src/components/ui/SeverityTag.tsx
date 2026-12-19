import type { Severity } from '../../api/incidents';
import { cn } from '../../lib/cn';
import { SEVERITY } from '../../lib/labels';

/** The only solid block of colour in a row, so the worst incidents stand out in a long list. */
export function SeverityTag({ severity }: { severity: Severity }) {
  const { label, tag } = SEVERITY[severity];
  return (
    <span
      className={cn(
        'inline-block w-fit rounded-xs px-1.5 font-mono text-xs leading-5 font-medium whitespace-nowrap',
        tag,
      )}
    >
      {label}
    </span>
  );
}
