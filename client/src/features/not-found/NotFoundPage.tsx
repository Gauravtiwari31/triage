import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-3 px-4">
      <p className="font-mono text-muted">404</p>
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="text-muted">The page you were looking for doesn't exist or has moved.</p>
      <Link
        to="/"
        className="mt-2 w-fit rounded-sm bg-ink px-3 py-2 font-medium text-white hover:bg-ink/85"
      >
        Go home
      </Link>
    </main>
  );
}
