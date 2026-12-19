import type { ComponentProps } from 'react';
import { FormField, type FormFieldProps } from './FormField';

type TextFieldProps = FormFieldProps & ComponentProps<'input'>;

/** A labelled input. Errors are announced and linked to the input for screen readers. */
export function TextField({ label, error, hint, id, ...inputProps }: TextFieldProps) {
  return (
    <FormField label={label} error={error} hint={hint} id={id}>
      {(control) => <input {...control} {...inputProps} />}
    </FormField>
  );
}
