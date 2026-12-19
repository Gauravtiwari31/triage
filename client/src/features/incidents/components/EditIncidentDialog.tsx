import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, toApiError } from '../../../api/http';
import { SEVERITIES, type Incident } from '../../../api/incidents';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { ErrorAlert } from '../../../components/ui/ErrorAlert';
import { SelectField } from '../../../components/ui/SelectField';
import { TextAreaField } from '../../../components/ui/TextAreaField';
import { TextField } from '../../../components/ui/TextField';
import { useToast } from '../../../components/ui/toast-context';
import { applyServerFieldErrors } from '../../../lib/form-errors';
import { SEVERITY } from '../../../lib/labels';
import { useEditIncident, useReloadIncident } from '../hooks/useIncident';

const editFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, { error: 'Use at least 5 characters' })
    .max(120, { error: 'Use at most 120 characters' }),
  severity: z.enum(SEVERITIES),
  description: z.string().trim().max(5000, { error: 'Use at most 5000 characters' }),
});

type EditForm = z.infer<typeof editFormSchema>;
const FIELDS = ['title', 'severity', 'description'] as const;
const SEVERITY_OPTIONS = SEVERITIES.map((severity) => ({
  value: severity,
  label: `${SEVERITY[severity].label} (${SEVERITY[severity].meaning})`,
}));

const toForm = ({ title, severity, description }: Incident): EditForm => ({
  title,
  severity,
  description,
});

export function EditIncidentDialog({
  incident,
  onClose,
}: {
  incident: Incident;
  onClose: () => void;
}) {
  const edit = useEditIncident(incident.id);
  const reloadIncident = useReloadIncident(incident.id);
  const showToast = useToast();
  // The version these fields came from. The page behind keeps refreshing; this must not, or a
  // teammate's change would be overwritten without anyone being told.
  const [version, setVersion] = useState(incident.version);
  const [formError, setFormError] = useState<Pick<ApiError, 'message' | 'requestId'> | null>(null);
  const form = useForm<EditForm>({
    resolver: zodResolver(editFormSchema),
    defaultValues: toForm(incident),
  });
  const { errors, dirtyFields } = form.formState;

  /** Takes over the latest values, except in the fields this person has edited. */
  const catchUp = async (conflict: ApiError) => {
    const latest = await reloadIncident();
    form.reset(toForm(latest), { keepDirtyValues: true });
    setVersion(latest.version);
    setFormError({
      message:
        'Someone else changed this incident while you were editing. Your edits are still here: check them, then save again.',
      requestId: conflict.requestId,
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    // Only what was edited is sent, so it can't undo someone else's change to another field.
    const changes = {
      ...(dirtyFields.title && { title: values.title }),
      ...(dirtyFields.severity && { severity: values.severity }),
      ...(dirtyFields.description && { description: values.description }),
    };
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    setFormError(null);
    edit.mutate(
      { expectedVersion: version, ...changes },
      {
        onSuccess: () => {
          showToast('Changes saved');
          onClose();
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
            catchUp(error).catch((reloadError: unknown) => setFormError(toApiError(reloadError)));
          } else if (!applyServerFieldErrors(error, FIELDS, form.setError)) {
            setFormError(toApiError(error));
          }
        },
      },
    );
  });

  const isResolved = incident.status === 'resolved';
  return (
    <Dialog title="Edit incident" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <ErrorAlert error={formError} />}
        <TextField label="Title" error={errors.title?.message} {...form.register('title')} />
        <SelectField
          label="Severity"
          options={SEVERITY_OPTIONS}
          error={errors.severity?.message}
          {...(isResolved && { hint: 'Reopen the incident to change its severity.' })}
          {...form.register('severity')}
          disabled={isResolved}
        />
        <TextAreaField
          label="Description"
          rows={5}
          hint="Only your team sees this."
          error={errors.description?.message}
          {...form.register('description')}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isPending={edit.isPending} pendingLabel="Saving…">
            Save changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
