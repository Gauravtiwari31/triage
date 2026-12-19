import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toApiError, type ApiError } from '../../../api/http';
import { Button } from '../../../components/ui/Button';
import { ErrorAlert } from '../../../components/ui/ErrorAlert';
import { TextAreaField } from '../../../components/ui/TextAreaField';
import { applyServerFieldErrors } from '../../../lib/form-errors';
import { useAddNote } from '../hooks/useIncident';

const noteFormSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, { error: 'Write a note first' })
    .max(2000, { error: 'Use at most 2000 characters' }),
});

type NoteFormValues = z.infer<typeof noteFormSchema>;

export function NoteForm({ incidentId }: { incidentId: string }) {
  const addNote = useAddNote(incidentId);
  const [formError, setFormError] = useState<ApiError | null>(null);
  const form = useForm<NoteFormValues>({
    resolver: zodResolver(noteFormSchema),
    defaultValues: { message: '' },
  });

  const onSubmit = form.handleSubmit(({ message }) => {
    setFormError(null);
    addNote.mutate(message, {
      // The text is only cleared once it is saved, so a failed request never loses it.
      onSuccess: () => form.reset(),
      onError: (error) => {
        if (!applyServerFieldErrors(error, ['message'], form.setError)) {
          setFormError(toApiError(error));
        }
      },
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col items-start gap-3">
      {formError && <ErrorAlert error={formError} />}
      <div className="w-full">
        <TextAreaField
          label="Add a note"
          rows={3}
          hint="Only your team sees notes. They never reach the status page."
          error={form.formState.errors.message?.message}
          {...form.register('message')}
        />
      </div>
      <Button
        type="submit"
        variant="secondary"
        isPending={addNote.isPending}
        pendingLabel="Adding…"
      >
        Add note
      </Button>
    </form>
  );
}
