import { cn } from '../../lib/cn';

/** A coloured dot and its text. Pass an entry from lib/labels.ts as `look`. */
export function Badge({ look }: { look: { label: string; badge: string; dot: string } }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        look.badge,
      )}
    >
      <span aria-hidden="true" className={cn('size-2 rounded-full', look.dot)} />
      {look.label}
    </span>
  );
}
