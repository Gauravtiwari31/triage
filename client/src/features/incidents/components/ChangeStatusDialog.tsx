import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, toApiError } from '../../../api/http';
import { INCIDENT_STATUSES, type Incident, type IncidentStatus } from '../../../api/incidents';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { ErrorAlert } from '../../../components/ui/ErrorAlert';
import { SelectField } from '../../../components/ui/SelectField';
import { StatusMark } from '../../../components/ui/StatusMark';
import { TextAreaField } from '../../../components/ui/TextAreaField';
import { useToast } from '../../../components/ui/toast-context';
import { applyServerFieldErrors } from '../../../lib/form-errors';
import { STATUS } from '../../../lib/labels';
import { useReloadIncident, useTransitionIncident } from '../hooks/useIncident';

const changeStatusFormSchema = z.object({
  // The select starts empty, and that is exactly what this refuses: the field can hold '', a
  // submitted status cannot, so the input and output types of the form differ.
  to: z
    .union([z.literal(''), z.enum(INCIDENT_STATUSES)])
    .refine((to): to is IncidentStatus => to !== '', { error: 'Choose a status' }),
  message: z
    .string()
    .trim()
    .min(3, { error: 'Use at least 3 characters' })
    .max(2000, { error: 'Use at most 2000 characters' }),
});

type ChangeStatusFields = z.input<typeof changeStatusFormSchema>;
type ChangeStatusValues = z.output<typeof changeStatusFormSchema>;

const FIELDS = ['to', 'message'] as const;

/**
 * The moves the lifecycle allows, as docs/REQUIREMENTS.md §6 and the server's `canTransition` in
 * incident.lifecycle.ts have them: never to the same status, and out of resolved only a reopen.
 * The server has the last word; this only keeps impossible moves off the list.
 */
function nextStatuses(from: IncidentStatus): IncidentStatus[] {
  return INCIDENT_STATUSES.filter(
    (to) => to !== from && (from !== 'resolved' || to === 'investigating'),
  );
}

/** Only a resolved incident starts with the choice made: it has exactly one, the reopen. */
function defaultTo(from: IncidentStatus): ChangeStatusFields['to'] {
  const next = nextStatuses(from);
  return next.length === 1 ? next[0] : '';
}

/**
 * The first allowed status can be a step backwards, and on anything but a SEV4 the result is
 * public, so nothing is preselected: the list is led by a placeholder the schema rejects. The one
 * exception is the single move out of resolved, where there is nothing to choose between.
 */
function optionsFor(from: IncidentStatus): { value: string; label: string }[] {
  const options = nextStatuses(from).map((to) => ({
    value: to,
    label: from === 'resolved' ? `${STATUS[to].label} (reopen)` : STATUS[to].label,
  }));
  return options.length === 1 ? options : [{ value: '', label: 'Choose a status' }, ...options];
}

export function ChangeStatusDialog({
  incident,
  onClose,
}: {
  incident: Incident;
  onClose: () => void;
}) {
  const transition = useTransitionIncident(incident.id);
  const reloadIncident = useReloadIncident(incident.id);
  const showToast = useToast();
  // The version and status this form was filled in against. The page behind keeps refreshing;
  // this must not, or a teammate's change would be overwritten without anyone being told. The
  // status is held with it because a conflict alone does not say the incident moved: any write
  // raises the version, a note included (BUG-10).
  const [base, setBase] = useState({ version: incident.version, status: incident.status });
  const [formError, setFormError] = useState<Pick<ApiError, 'message' | 'requestId'> | null>(null);
  const form = useForm<ChangeStatusFields, unknown, ChangeStatusValues>({
    resolver: zodResolver(changeStatusFormSchema),
    defaultValues: { to: defaultTo(incident.status), message: '' },
  });
  const { errors } = form.formState;

  /** Takes in whatever changed, and keeps the message already written. */
  const catchUp = async (conflict: ApiError) => {
    const latest = await reloadIncident();
    const hasMoved = latest.status !== base.status;
    setBase({ version: latest.version, status: latest.status });
    // Only a move changes which moves are legal, so only a move restarts the choice. After a note
    // or a severity change the chosen status is as valid as it was, and throwing it away would
    // make the person pick it again for nothing. What was typed stays either way.
    form.reset({
      to: hasMoved ? defaultTo(latest.status) : form.getValues('to'),
      message: form.getValues('message'),
    });
    setFormError({
      message: hasMoved
        ? `Someone else moved this incident to ${STATUS[latest.status].label} while you were writing. Your message is still here: choose where it goes now and send again.`
        : `Someone else updated this incident while you were writing. It is still ${STATUS[latest.status].label}, so your choice and message are here: send again.`,
      requestId: conflict.requestId,
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    transition.mutate(
      { expectedVersion: base.version, to: values.to, message: values.message },
      {
        onSuccess: () => {
          showToast(`Status changed to ${STATUS[values.to].label}`);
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

  return (
    <Dialog title="Change status" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <ErrorAlert error={formError} />}
        <p className="flex items-baseline gap-2">
          <span className="text-muted">Now</span>
          <StatusMark status={incident.status} />
        </p>
        <SelectField
          label="Status"
          options={optionsFor(incident.status)}
          error={errors.to?.message}
          {...form.register('to')}
        />
        <TextAreaField
          label="Message"
          hint={
            incident.severity === 'SEV4'
              ? 'SEV4 incidents are not on the status page, so only your team sees this.'
              : 'Customers will see this on the status page.'
          }
          error={errors.message?.message}
          {...form.register('message')}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isPending={transition.isPending} pendingLabel="Changing…">
            Change status
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
