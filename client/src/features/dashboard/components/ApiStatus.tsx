import { ApiError } from '../../../api/http';
import { Button } from '../../../components/ui/Button';
import { useHealth } from '../hooks/useHealth';

export function ApiStatus() {
  const health = useHealth();

  if (health.isPending) {
    return <StatusRow dotClassName="bg-edge motion-safe:animate-pulse" label="Checking the API…" />;
  }

  if (health.isError) {
    const requestId = health.error instanceof ApiError ? health.error.requestId : undefined;
    return (
      <div className="w-full border-l-4 border-sev1 bg-wash px-3 py-2">
        <StatusRow dotClassName="bg-sev1" label="API unreachable" />
        <p className="mt-2 text-muted">{health.error.message}</p>
        {requestId && <p className="mt-1 text-xs text-muted">Request ID: {requestId}</p>}
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => void health.refetch()}
          isPending={health.isFetching}
          pendingLabel="Retrying…"
        >
          Retry
        </Button>
      </div>
    );
  }

  return <StatusRow dotClassName="bg-ok" label="API online · database up" />;
}

function StatusRow({ dotClassName, label }: { dotClassName: string; label: string }) {
  return (
    <p className="flex items-center gap-2 text-muted" role="status">
      <span aria-hidden="true" className={`inline-block size-2.5 rounded-full ${dotClassName}`} />
      {label}
    </p>
  );
}
