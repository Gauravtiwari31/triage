import type { ReactNode } from 'react';

/** Centered placeholder for a whole page: loading, or an error with its own action. */
export function FullPageStatus({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4" aria-live="polite">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center text-sm text-slate-600">
        {children}
      </div>
    </main>
  );
}
