import { Link, NavLink, Outlet } from 'react-router';
import { useCurrentUser } from '../../features/auth/current-user';
import { useLogout } from '../../features/auth/hooks/useLogout';
import { cn } from '../../lib/cn';
import { Button } from '../ui/Button';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard' },
  { to: '/incidents', label: 'Incidents' },
  { to: '/services', label: 'Services' },
  { to: '/status', label: 'Status page' },
] as const;

/** Header and nav around every signed-in page. */
export function AppShell() {
  const user = useCurrentUser();
  const logout = useLogout();

  const signOut = () => {
    logout.mutate();
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            Triage
          </Link>
          <nav aria-label="Main" className="flex flex-wrap gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-2 py-1 text-sm font-medium whitespace-nowrap',
                    isActive
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:text-slate-900',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <Link
              to="/incidents/new"
              className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              Declare incident
            </Link>
            {/* Left out on phones, where it would push "Sign out" onto a third row. */}
            <span className="hidden text-sm text-slate-700 sm:inline">
              {user.name}{' '}
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                {user.role}
              </span>
            </span>
            <Button
              variant="secondary"
              onClick={signOut}
              isPending={logout.isPending}
              pendingLabel="Signing out…"
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
