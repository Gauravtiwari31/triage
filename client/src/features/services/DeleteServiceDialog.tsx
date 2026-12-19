import { ApiError, toApiError } from '../../api/http';
import type { Service } from '../../api/services';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { useToast } from '../../components/ui/toast-context';
import { useArchiveService, useDeleteService } from './hooks/useServices';

/** Confirms a delete. A service that incidents list can't be deleted, so it offers to archive. */
export function DeleteServiceDialog({
  service,
  onClose,
}: {
  service: Service;
  onClose: () => void;
}) {
  const remove = useDeleteService();
  const archive = useArchiveService();
  const showToast = useToast();
  const error = archive.error ?? remove.error;
  const isInUse = remove.error instanceof ApiError && remove.error.code === 'SERVICE_IN_USE';

  const confirmDelete = () => {
    remove.mutate(service.id, {
      onSuccess: () => {
        showToast(`${service.name} deleted`);
        onClose();
      },
    });
  };
  const archiveInstead = () => {
    archive.mutate(
      { id: service.id, isArchived: true },
      {
        onSuccess: () => {
          showToast(`${service.name} archived`);
          onClose();
        },
      },
    );
  };

  return (
    <Dialog title={`Delete ${service.name}?`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {error && <ErrorAlert error={toApiError(error)} />}
        <p className="text-sm text-slate-700">
          {isInUse
            ? 'Archiving hides it from new incidents and from the status page. Past incidents keep it, and you can restore it later.'
            : 'This can’t be undone.'}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {!isInUse && (
            <Button
              variant="danger"
              onClick={confirmDelete}
              isPending={remove.isPending}
              pendingLabel="Deleting…"
            >
              Delete
            </Button>
          )}
          {isInUse && !service.isArchived && (
            <Button
              onClick={archiveInstead}
              isPending={archive.isPending}
              pendingLabel="Archiving…"
            >
              Archive instead
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
