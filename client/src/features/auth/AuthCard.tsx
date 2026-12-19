import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Wordmark } from '../../components/ui/Wordmark';

/** The frame around "Sign in" and "Create your account". */
export function AuthCard({
  title,
  footer,
  children,
}: {
  title: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Wordmark />
          <Link to="/status" className="text-white/70 hover:text-white focus-visible:outline-white">
            Service status
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-sm px-4 py-12 sm:py-20">
        <h1 className="mb-6 text-xl font-semibold">{title}</h1>
        {children}
        <p className="mt-6 border-t border-line pt-4 text-muted">{footer}</p>
      </main>
    </div>
  );
}
