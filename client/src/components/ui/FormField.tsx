import { useId, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface FormFieldProps {
  label: string;
  error?: string | undefined;
  hint?: string;
}

/** What the input, select or textarea needs, so its label and error are announced with it. */
interface ControlProps {
  id: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
  className: string;
}

/** Label, control, hint and error: the frame every form field shares. */
export function FormField({
  label,
  error,
  hint,
  id,
  children,
}: FormFieldProps & { id?: string | undefined; children: (control: ControlProps) => ReactNode }) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const messageId = `${controlId}-message`;
  const message = error ?? hint;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={controlId} className="text-sm font-medium text-slate-800">
        {label}
      </label>
      {children({
        id: controlId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': message ? messageId : undefined,
        className: cn(
          'rounded-md border bg-white px-3 py-2 text-sm shadow-xs',
          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900',
          error ? 'border-red-500' : 'border-slate-300',
        ),
      })}
      {message && (
        <p id={messageId} className={cn('text-xs', error ? 'text-red-700' : 'text-slate-500')}>
          {message}
        </p>
      )}
    </div>
  );
}
