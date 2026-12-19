import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toApiError, type ApiError } from '../../api/http';
import { SERVICE_TIERS, type Service } from '../../api/services';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { SelectField } from '../../components/ui/SelectField';
import { TextAreaField } from '../../components/ui/TextAreaField';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/toast-context';
import { applyServerFieldErrors } from '../../lib/form-errors';
import { TIER_LABEL } from '../../lib/labels';
import { useSaveService } from './hooks/useServices';

const serviceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: 'Use at least 2 characters' })
    .max(60, { error: 'Use at most 60 characters' }),
  tier: z.enum(SERVICE_TIERS),
  ownerTeam: z.string().trim().max(60, { error: 'Use at most 60 characters' }),
  description: z.string().trim().max(500, { error: 'Use at most 500 characters' }),
});

type ServiceForm = z.infer<typeof serviceFormSchema>;
const FIELDS = ['name', 'tier', 'ownerTeam', 'description'] as const;
const TIER_OPTIONS = SERVICE_TIERS.map((tier) => ({ value: tier, label: TIER_LABEL[tier] }));

/** Adds a service, or edits the one given. */
export function ServiceDialog({ service, onClose }: { service?: Service; onClose: () => void }) {
  const save = useSaveService(service?.id);
  const showToast = useToast();
  const [formError, setFormError] = useState<ApiError | null>(null);
  const form = useForm<ServiceForm>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: {
      name: service?.name ?? '',
      tier: service?.tier ?? 'standard',
      ownerTeam: service?.ownerTeam ?? '',
      description: service?.description ?? '',
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    save.mutate(values, {
      onSuccess: (saved) => {
        showToast(service ? `${saved.name} saved` : `${saved.name} added`);
        onClose();
      },
      onError: (error) => {
        if (!applyServerFieldErrors(error, FIELDS, form.setError)) {
          setFormError(toApiError(error));
        }
      },
    });
  });

  return (
    <Dialog title={service ? `Edit ${service.name}` : 'Add a service'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <ErrorAlert error={formError} />}
        <TextField
          label="Name"
          hint="Customers see this name on the status page."
          error={errors.name?.message}
          {...form.register('name')}
        />
        <SelectField
          label="Tier"
          options={TIER_OPTIONS}
          error={errors.tier?.message}
          {...form.register('tier')}
        />
        <TextField
          label="Owner team (optional)"
          error={errors.ownerTeam?.message}
          {...form.register('ownerTeam')}
        />
        <TextAreaField
          label="Description (optional)"
          rows={3}
          error={errors.description?.message}
          {...form.register('description')}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isPending={save.isPending} pendingLabel="Saving…">
            {service ? 'Save changes' : 'Add service'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
