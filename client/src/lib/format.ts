const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "INC-0039": padded, so a list of them lines up. */
export function formatIncidentNumber(number: number): string {
  return `INC-${String(number).padStart(4, '0')}`;
}

/** "2 h 5 min", "3 d 4 h": the two largest units, which is as exact as an incident needs. */
export function formatDuration(ms: number): string {
  if (ms < MINUTE) return 'under a minute';
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  const parts =
    days > 0
      ? [`${days} d`, hours && `${hours} h`]
      : [hours && `${hours} h`, minutes && `${minutes} min`];
  return parts.filter(Boolean).join(' ');
}

/** "+12 min": how long after the start something happened, as a stamp in a log. */
export function formatOffset(ms: number): string {
  return ms < MINUTE ? '+0 min' : `+${formatDuration(ms)}`;
}

/** "just now", "12 min ago", "3 d ago". A time slightly ahead (clocks differ) is "just now". */
export function formatRelative(iso: string, now: number): string {
  const elapsed = now - Date.parse(iso);
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`;
  return `${Math.floor(elapsed / DAY)} d ago`;
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** A date and time in the reader's own language and time zone. */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}
