import type { ApiError } from '../../api/http';

/** A form- or page-level error, with the request ID so a bug report can be traced in the logs. */
export function ErrorAlert({ error }: { error: Pick<ApiError, 'message' | 'requestId'> }) {
  return (
    <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm">
      <p className="text-red-800">{error.message}</p>
      {error.requestId && (
        <p className="mt-1 text-xs text-red-700/70">Request ID: {error.requestId}</p>
      )}
    </div>
  );
}
