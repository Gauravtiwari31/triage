import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { toApiError } from '../../api/http';
import type { Service } from '../../api/services';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { ErrorState } from '../../components/ui/ErrorState';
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
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Services</h1>
          <p className="mt-1 text-slate-600">
            The things that can break. Each one gets a row on the status page.
          </p>
        </div>
        {isAdmin && <Button onClick={() => setDialog({ kind: 'add' })}>Add service</Button>}
      </header>

      <label className="flex w-fit items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(event) =>
            setSearchParams(event.target.checked ? { archived: 'true' } : {}, { replace: true })
          }
          className="size-4 accent-slate-900"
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
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {services.data.map((service) => (
            <li key={service.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="font-medium wrap-anywhere">
                  {service.name}{' '}
                  {service.isArchived && (
                    <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                      Archived
                    </span>
                  )}
                </h2>
                {service.description && (
                  <p className="text-sm wrap-anywhere text-slate-600">{service.description}</p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  {TIER_LABEL[service.tier]} tier
                  {service.ownerTeam && ` · Owned by ${service.ownerTeam}`}
                </p>
              </div>
              {isAdmin && (
                // The service's name goes into each button for screen readers.
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    aria-label={`Edit ${service.name}`}
                    onClick={() => setDialog({ kind: 'edit', service })}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    aria-label={`${service.isArchived ? 'Restore' : 'Archive'} ${service.name}`}
                    onClick={() => toggleArchived(service)}
                    isPending={archive.isPending && archive.variables.id === service.id}
                  >
                    {service.isArchived ? 'Restore' : 'Archive'}
                  </Button>
                  <Button
                    variant="secondary"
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
