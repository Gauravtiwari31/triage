import type { ComponentProps } from 'react';
import { FormField, type FormFieldProps } from './FormField';

type SelectFieldProps = FormFieldProps &
  ComponentProps<'select'> & { options: readonly { value: string; label: string }[] };

export function SelectField({ label, error, hint, id, options, ...selectProps }: SelectFieldProps) {
  return (
    <FormField label={label} error={error} hint={hint} id={id}>
      {(control) => (
        <select {...control} {...selectProps}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}
