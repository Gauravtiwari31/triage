import { FullPageStatus } from '../components/ui/FullPageStatus';

/** Shown instead of the router's developer page when a screen fails to render. */
export function CrashPage() {
  return (
    <FullPageStatus>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Something went wrong</h1>
      <p>This page stopped working. Reloading it usually helps.</p>
      {/* A full page load, not a <Link>: it starts the app afresh. */}
      <a href="/" className="font-medium text-slate-900 underline">
        Reload Triage
      </a>
    </FullPageStatus>
  );
}
