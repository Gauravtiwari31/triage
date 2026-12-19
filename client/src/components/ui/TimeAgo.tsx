import { formatDateTime, formatRelative } from '../../lib/format';
import { useNow } from '../../lib/useNow';

/** "12 min ago", with the exact local date and time on hover. */
export function TimeAgo({ iso }: { iso: string }) {
  const now = useNow();
  return (
    <time dateTime={iso} title={formatDateTime(iso)}>
      {formatRelative(iso, now)}
    </time>
  );
}
