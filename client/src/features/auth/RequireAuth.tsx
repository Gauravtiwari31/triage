import { Navigate, Outlet, useLocation } from 'react-router';
import { ApiError } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { FullPageStatus } from '../../components/ui/FullPageStatus';
import { CurrentUserContext } from './current-user';
import { useMe } from './hooks/useMe';

/**
 * Guards signed-in routes. Signed out (including after sign-out or an expired session)
 * → /login, remembering where you were going. Signed in → provides the user to the pages.
 */
export function RequireAuth() {
  const me = useMe();
  const location = useLocation();

  if (me.isPending) {
    return <FullPageStatus>Loading…</FullPageStatus>;
  }
  if (me.isError) {
    const error =
      me.error instanceof ApiError ? me.error : { message: me.error.message, requestId: undefined };
    return (
      <FullPageStatus>
        <ErrorAlert error={error} />
        <Button variant="secondary" isPending={me.isFetching} onClick={() => void me.refetch()}>
          Retry
        </Button>
      </FullPageStatus>
    );
  }
  if (!me.data) {
    const here = `${location.pathname}${location.search}`;
    const to = here === '/' ? '/login' : `/login?next=${encodeURIComponent(here)}`;
    return <Navigate to={to} replace />;
  }
  return (
    <CurrentUserContext value={me.data}>
      <Outlet />
    </CurrentUserContext>
  );
}
