import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

type Variant = 'primary' | 'secondary' | 'danger' | 'quiet';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink px-3 text-white hover:bg-ink/85',
  secondary: 'border border-edge bg-white px-3 text-ink hover:bg-wash',
  danger: 'bg-sev1 px-3 text-white hover:bg-sev1/85',
  // For actions repeated on every row, where a border around each would be all you see.
  quiet: 'text-accent underline-offset-2 hover:underline',
};

interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
  /** Disables the button and swaps in `pendingLabel`, so a slow request can't be sent twice. */
  isPending?: boolean;
  pendingLabel?: string;
}

export function Button({
  variant = 'primary',
  isPending = false,
  pendingLabel,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
      className={cn(
        'inline-flex min-h-9 items-center justify-center gap-2 rounded-sm text-sm font-medium',
        'cursor-pointer pointer-coarse:min-h-11',
        'disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {isPending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
