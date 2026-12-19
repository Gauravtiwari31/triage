import { Link, NavLink, Outlet } from 'react-router';
import { useCurrentUser } from '../../features/auth/current-user';
import { useLogout } from '../../features/auth/hooks/useLogout';
import { cn } from '../../lib/cn';
import { Wordmark } from '../ui/Wordmark';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard' },
  { to: '/incidents', label: 'Incidents' },
  { to: '/services', label: 'Services' },
  { to: '/status', label: 'Status page' },
] as const;

/** Header and nav around every signed-in page. On a phone the nav gets its own row. */
export function AppShell() {
  const user = useCurrentUser();
  const logout = useLogout();

  const signOut = () => {
    logout.mutate();
  };

  return (
    <div className="min-h-screen">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4 sm:px-6">
          <Link to="/" className="py-3 focus-visible:outline-white">
            <Wordmark />
          </Link>
          <nav
            aria-label="Main"
            className="order-last -mx-2 flex w-full flex-wrap md:order-none md:w-auto"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'border-b-2 px-2 pt-3 pb-2.5 whitespace-nowrap focus-visible:-outline-offset-2 focus-visible:outline-white',
                    isActive
                      ? 'border-white font-medium'
                      : 'border-transparent text-white/70 hover:text-white',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            {/* Left out on phones, where it would not fit next to the buttons. */}
            <span className="hidden text-white/70 lg:inline">
              <span className="text-white">{user.name}</span> · <span>{user.role}</span>
            </span>
            <button
              type="button"
              onClick={signOut}
              disabled={logout.isPending}
              className="py-2 text-white/70 hover:text-white focus-visible:outline-white"
            >
              {logout.isPending ? 'Signing out…' : 'Sign out'}
            </button>
            <Link
              to="/incidents/new"
              className="rounded-sm bg-sev1 px-3 py-1.5 font-medium whitespace-nowrap hover:bg-sev1/80 focus-visible:outline-white"
            >
              Declare incident
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
