import type { ReactNode } from 'react';

/** What a list shows when there is nothing in it: why, and what to do next. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 px-4 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="text-sm text-slate-600">{children}</div>}
    </div>
  );
}
