import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { toApiError, type ApiError } from '../../api/http';
import { SEVERITIES } from '../../api/incidents';
import { Button } from '../../components/ui/Button';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageHeader } from '../../components/ui/PageHeader';
import { SeverityTag } from '../../components/ui/SeverityTag';
import { Skeleton } from '../../components/ui/Skeleton';
import { TextAreaField } from '../../components/ui/TextAreaField';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/toast-context';
import { applyServerFieldErrors } from '../../lib/form-errors';
import { formatIncidentNumber } from '../../lib/format';
import { SEVERITY } from '../../lib/labels';
import { usePageTitle } from '../../lib/usePageTitle';
import { useServices } from '../services/hooks/useServices';
import { useDeclareIncident } from './hooks/useIncident';

const declareFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, { error: 'Use at least 5 characters' })
    .max(120, { error: 'Use at most 120 characters' }),
  severity: z.enum(SEVERITIES, { error: 'Choose how bad it is' }),
  services: z
    .array(z.string())
    .min(1, { error: 'Choose at least one service' })
    .max(10, { error: 'Choose at most 10 services' }),
  // A local date and time without a zone, as <input type="datetime-local"> gives it; may be empty.
  startedAt: z.string().refine((value) => value === '' || new Date(value).getTime() <= Date.now(), {
    error: 'The start time cannot be in the future',
  }),
  description: z.string().trim().max(5000, { error: 'Use at most 5000 characters' }),
});

type DeclareForm = z.infer<typeof declareFormSchema>;
const FIELDS = ['title', 'severity', 'services', 'startedAt', 'description'] as const;

export function NewIncidentPage() {
  usePageTitle('Declare an incident');
  const navigate = useNavigate();
  const showToast = useToast();
  const services = useServices();
  const declare = useDeclareIncident();
  const [formError, setFormError] = useState<ApiError | null>(null);
  const form = useForm<DeclareForm>({
    resolver: zodResolver(declareFormSchema),
    defaultValues: { title: '', services: [], startedAt: '', description: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(({ startedAt, ...values }) => {
    setFormError(null);
    declare.mutate(
      { ...values, ...(startedAt && { startedAt: new Date(startedAt).toISOString() }) },
      {
        onSuccess: (incident) => {
          showToast(`${formatIncidentNumber(incident.number)} declared`);
          void navigate(`/incidents/${incident.id}`);
        },
        onError: (error) => {
          if (!applyServerFieldErrors(error, FIELDS, form.setError)) {
            setFormError(toApiError(error));
          }
        },
      },
    );
  });

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader title="Declare an incident" />

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        {formError && <ErrorAlert error={formError} />}
        <TextField
          label="Title"
          placeholder="Checkout API returning 502s"
          hint="Customers see this on the status page, unless it’s a SEV4."
          error={errors.title?.message}
          {...form.register('title')}
        />

        <fieldset aria-describedby={errors.severity ? 'severity-error' : undefined}>
          <legend className="font-medium">Severity</legend>
          <div className="mt-1 divide-y divide-line border-y border-line">
            {SEVERITIES.map((severity) => (
              <label
                key={severity}
                className="flex cursor-pointer items-center gap-3 px-2 py-2.5 hover:bg-wash has-checked:bg-wash"
              >
                <input
                  type="radio"
                  value={severity}
                  className="size-4 shrink-0 accent-ink"
                  {...form.register('severity')}
                />
                <SeverityTag severity={severity} />
                <span>{SEVERITY[severity].meaning}</span>
              </label>
            ))}
          </div>
          {errors.severity && (
            <p id="severity-error" className="mt-1 text-xs text-sev1">
              {errors.severity.message}
            </p>
          )}
        </fieldset>

        <fieldset aria-describedby={errors.services ? 'services-error' : undefined}>
          <legend className="font-medium">Affected services</legend>
          <div className="mt-2">
            {services.isPending && <Skeleton label="Loading services…" lines={2} />}
            {services.isError && (
              <ErrorState
                error={services.error}
                onRetry={() => void services.refetch()}
                isRetrying={services.isFetching}
              />
            )}
            {services.data?.length === 0 && (
              <p className="text-sm text-muted">
                There are no services yet. An admin can add them in{' '}
                <Link to="/services" className="underline">
                  Services
                </Link>
                .
              </p>
            )}
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {services.data?.map((service) => (
                <label key={service.id} className="flex items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    value={service.id}
                    className="size-4 accent-ink"
                    {...form.register('services')}
                  />
                  <span className="wrap-anywhere">{service.name}</span>
                </label>
              ))}
            </div>
          </div>
          {errors.services && (
            <p id="services-error" className="mt-1 text-xs text-sev1">
              {errors.services.message}
            </p>
          )}
        </fieldset>

        <TextField
          label="Started at (optional)"
          type="datetime-local"
          hint="Leave it empty if it started just now."
          error={errors.startedAt?.message}
          {...form.register('startedAt')}
        />
        <TextAreaField
          label="Description (optional)"
          hint="Only your team sees this."
          error={errors.description?.message}
          {...form.register('description')}
        />
        <Button
          type="submit"
          className="self-start"
          isPending={declare.isPending}
          pendingLabel="Declaring…"
        >
          Declare incident
        </Button>
      </form>
    </div>
  );
}
