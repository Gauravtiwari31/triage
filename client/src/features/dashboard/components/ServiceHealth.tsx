import { Link } from 'react-router';
import { ErrorState } from '../../../components/ui/ErrorState';
import { ServiceStatusMark } from '../../../components/ui/ServiceStatusMark';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useStatusPage } from '../../status/hooks/useStatusPage';
import { DashboardSection } from './DashboardSection';

/** Every service, exactly as customers see it on the status page right now. */
export function ServiceHealth() {
  const status = useStatusPage();
  return (
    <DashboardSection
      title="What customers see"
      action={
        <Link to="/status" className="text-accent underline-offset-2 hover:underline">
          Public status page
        </Link>
      }
    >
      {status.isPending && <Skeleton label="Loading the status of each service…" lines={2} />}
      {status.isError && (
        <ErrorState
          error={status.error}
          onRetry={() => void status.refetch()}
          isRetrying={status.isFetching}
        />
      )}
      {status.data && (
        <ul className="grid gap-x-10 border-t border-line sm:grid-cols-2">
          {status.data.services.map((service) => (
            <li
              key={service.name}
              className="flex items-center justify-between gap-4 border-b border-line py-2.5"
            >
              <span className="min-w-0 font-medium wrap-anywhere">{service.name}</span>
              <ServiceStatusMark status={service.status} />
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}
