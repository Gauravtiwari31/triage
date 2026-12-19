import type { ReactNode } from 'react';

/** A page's title, with its main action on the right. */
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      {children}
    </header>
  );
}
