import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { toApiError } from '../../api/http';
import type { Service } from '../../api/services';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toast-context';
import { TIER_LABEL } from '../../lib/labels';
import { usePageTitle } from '../../lib/usePageTitle';
import { useCurrentUser } from '../auth/current-user';
import { DeleteServiceDialog } from './DeleteServiceDialog';
import { useArchiveService, useServices } from './hooks/useServices';
import { ServiceDialog } from './ServiceDialog';

type OpenDialog = { kind: 'add' } | { kind: 'edit' | 'delete'; service: Service } | null;

/** The catalog. Everyone can read it; only admins see the buttons (and the API checks again). */
export function ServicesPage() {
  usePageTitle('Services');
  const isAdmin = useCurrentUser().role === 'admin';
  const [searchParams, setSearchParams] = useSearchParams();
  const showArchived = searchParams.get('archived') === 'true';
  const services = useServices(showArchived);
  const archive = useArchiveService();
  const showToast = useToast();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const closeDialog = () => setDialog(null);

  const toggleArchived = (service: Service) => {
    const isArchived = !service.isArchived;
    archive.mutate(
      { id: service.id, isArchived },
      { onSuccess: () => showToast(`${service.name} ${isArchived ? 'archived' : 'restored'}`) },
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Services">
        {isAdmin && <Button onClick={() => setDialog({ kind: 'add' })}>Add service</Button>}
      </PageHeader>

      <label className="flex w-fit items-center gap-2">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(event) =>
            setSearchParams(event.target.checked ? { archived: 'true' } : {}, { replace: true })
          }
          className="size-4 accent-ink"
        />
        Show archived services
      </label>

      {archive.error && <ErrorAlert error={toApiError(archive.error)} />}
      {services.isPending && <Skeleton label="Loading services…" />}
      {services.isError && (
        <ErrorState
          error={services.error}
          onRetry={() => void services.refetch()}
          isRetrying={services.isFetching}
        />
      )}
      {services.data?.length === 0 && (
        <EmptyState title="No services yet">
          {isAdmin
            ? 'Add the first one, so incidents can say what is affected.'
            : 'An admin can add them here.'}
        </EmptyState>
      )}
      {services.data && services.data.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {services.data.map((service) => (
            <li key={service.id} className="flex flex-wrap items-start gap-x-6 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="font-medium wrap-anywhere">
                  {service.name}{' '}
                  {service.isArchived && (
                    <span className="ml-1 rounded-xs border border-edge px-1 text-xs font-normal text-muted">
                      Archived
                    </span>
                  )}
                </h2>
                {service.description && <p className="wrap-anywhere">{service.description}</p>}
                <p className="text-muted">
                  {TIER_LABEL[service.tier]} tier
                  {service.ownerTeam && ` · Owned by ${service.ownerTeam}`}
                </p>
              </div>
              {isAdmin && (
                // The service's name goes into each button for screen readers.
                <div className="flex gap-4">
                  <Button
                    variant="quiet"
                    aria-label={`Edit ${service.name}`}
                    onClick={() => setDialog({ kind: 'edit', service })}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="quiet"
                    aria-label={`${service.isArchived ? 'Restore' : 'Archive'} ${service.name}`}
                    onClick={() => toggleArchived(service)}
                    isPending={archive.isPending && archive.variables.id === service.id}
                  >
                    {service.isArchived ? 'Restore' : 'Archive'}
                  </Button>
                  <Button
                    variant="quiet"
                    aria-label={`Delete ${service.name}`}
                    onClick={() => setDialog({ kind: 'delete', service })}
                  >
                    Delete
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {dialog?.kind === 'add' && <ServiceDialog onClose={closeDialog} />}
      {dialog?.kind === 'edit' && <ServiceDialog service={dialog.service} onClose={closeDialog} />}
      {dialog?.kind === 'delete' && (
        <DeleteServiceDialog service={dialog.service} onClose={closeDialog} />
      )}
    </div>
  );
}
