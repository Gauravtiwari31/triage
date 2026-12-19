import { toApiError } from '../../api/http';
import { Button } from './Button';
import { ErrorAlert } from './ErrorAlert';

/** A failed load: what went wrong, the request ID, and a way to try again. */
export function ErrorState({
  error,
  onRetry,
  isRetrying,
}: {
  error: unknown;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <ErrorAlert error={toApiError(error)} />
      <Button variant="secondary" onClick={onRetry} isPending={isRetrying} pendingLabel="Retrying…">
        Retry
      </Button>
    </div>
  );
}
