import { ApiError } from '../../api/http';
import { useHealth } from './hooks/useHealth';

export function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-8 px-4 py-12">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Triage</h1>
        <p className="mt-2 text-slate-600">
          Declare, coordinate, resolve, learn: incident management and a public status page for
          small engineering teams.
        </p>
      </header>
      <ApiStatus />
    </main>
  );
}

function ApiStatus() {
  const health = useHealth();

  if (health.isPending) {
    return <StatusRow dotClassName="bg-slate-300 animate-pulse" label="Checking the API…" />;
  }

  if (health.isError) {
    const requestId = health.error instanceof ApiError ? health.error.requestId : undefined;
    return (
      <div className="rounded-lg border border-red-200 bg-white p-4">
        <StatusRow dotClassName="bg-red-600" label="API unreachable" />
        <p className="mt-2 text-sm text-slate-600">{health.error.message}</p>
        {requestId && <p className="mt-1 text-xs text-slate-400">Request ID: {requestId}</p>}
        <button
          type="button"
          onClick={() => void health.refetch()}
          disabled={health.isFetching}
          className="mt-3 rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-50"
        >
          {health.isFetching ? 'Retrying…' : 'Retry'}
        </button>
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
