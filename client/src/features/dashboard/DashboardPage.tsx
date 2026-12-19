import { usePageTitle } from '../../lib/usePageTitle';
import { useCurrentUser } from '../auth/current-user';
import { OpenIncidents } from '../incidents/components/OpenIncidents';
import { ApiStatus } from './components/ApiStatus';

export function DashboardPage() {
  usePageTitle('Dashboard');
  const user = useCurrentUser();

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back, {user.name}</h1>
        <p className="mt-1 text-slate-600">
          Declare, coordinate, resolve, learn: incident management and a public status page for
          small engineering teams.
        </p>
      </header>
      <OpenIncidents />
      <ApiStatus />
    </div>
  );
}
