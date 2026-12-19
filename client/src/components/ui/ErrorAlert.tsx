import type { ApiError } from '../../api/http';

/** A form- or page-level error, with the request ID so a bug report can be traced in the logs. */
export function ErrorAlert({ error }: { error: Pick<ApiError, 'message' | 'requestId'> }) {
  return (
    <div role="alert" className="border-l-4 border-sev1 bg-wash px-3 py-2">
      <p>{error.message}</p>
      {error.requestId && <p className="mt-1 text-xs text-muted">Request ID: {error.requestId}</p>}
    </div>
  );
}
