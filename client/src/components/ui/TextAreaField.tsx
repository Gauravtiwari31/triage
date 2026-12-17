import type { ComponentProps } from 'react';
import { FormField, type FormFieldProps } from './FormField';

type TextAreaFieldProps = FormFieldProps & ComponentProps<'textarea'>;

export function TextAreaField({ label, error, hint, id, ...textAreaProps }: TextAreaFieldProps) {
  return (
    <FormField label={label} error={error} hint={hint} id={id}>
      {(control) => <textarea rows={4} {...control} {...textAreaProps} />}
    </FormField>
  );
}
