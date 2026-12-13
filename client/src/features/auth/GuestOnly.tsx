import { Navigate, Outlet, useSearchParams } from 'react-router';
import { FullPageStatus } from '../../components/ui/FullPageStatus';
import { safeNextPath } from '../../lib/safe-next-path';
import { useMe } from './hooks/useMe';

/**
 * Wraps /login and /register. Once there is a user (already signed in, or the form just
 * succeeded and set ['me']), it moves on to `?next=` or the dashboard.
 */
export function GuestOnly() {
  const me = useMe();
  const [searchParams] = useSearchParams();

  if (me.isPending) {
    return <FullPageStatus>Loading…</FullPageStatus>;
  }
  if (me.data) {
    return <Navigate to={safeNextPath(searchParams.get('next'))} replace />;
  }
  return <Outlet />;
}
