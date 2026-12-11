import { ApiError } from '../../../api/http';
import { Button } from '../../../components/ui/Button';
import { useHealth } from '../hooks/useHealth';

export function ApiStatus() {
  const health = useHealth();

  if (health.isPending) {
    return <StatusRow dotClassName="animate-pulse bg-slate-300" label="Checking the API…" />;
  }

  if (health.isError) {
    const requestId = health.error instanceof ApiError ? health.error.requestId : undefined;
    return (
      <div className="rounded-lg border border-red-200 bg-white p-4">
        <StatusRow dotClassName="bg-red-600" label="API unreachable" />
        <p className="mt-2 text-sm text-slate-600">{health.error.message}</p>
        {requestId && <p className="mt-1 text-xs text-slate-400">Request ID: {requestId}</p>}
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

  return <StatusRow dotClassName="bg-green-600" label="API online · database up" />;
}

function StatusRow({ dotClassName, label }: { dotClassName: string; label: string }) {
  return (
    <p className="flex items-center gap-2 text-sm font-medium" role="status">
      <span aria-hidden="true" className={`inline-block size-2.5 rounded-full ${dotClassName}`} />
      {label}
    </p>
  );
}
