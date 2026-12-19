import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { toApiError, type ApiError } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { TextField } from '../../components/ui/TextField';
import { applyServerFieldErrors } from '../../lib/form-errors';
import { usePageTitle } from '../../lib/usePageTitle';
import { AuthCard } from './AuthCard';
import { useRegister } from './hooks/useRegister';

// Mirrors the server's rules for instant feedback. The server still checks everything.
const registerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: 'Use at least 2 characters' })
    .max(60, { error: 'Use at most 60 characters' }),
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'Enter a valid email address' })),
  password: z
    .string()
    .min(8, { error: 'Use at least 8 characters' })
    .refine((password) => new TextEncoder().encode(password).length <= 72, {
      error: 'Use at most 72 bytes (about 72 plain characters)',
    }),
});

type RegisterForm = z.infer<typeof registerFormSchema>;
const FIELDS = ['name', 'email', 'password'] as const;

export function RegisterPage() {
  usePageTitle('Create an account');
  const [searchParams] = useSearchParams();
  const registerUser = useRegister();
  const [formError, setFormError] = useState<ApiError | null>(null);
  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    registerUser.mutate(values, {
      onError: (error) => {
        if (!applyServerFieldErrors(error, FIELDS, form.setError)) {
          setFormError(toApiError(error));
        }
      },
    });
  });

  const next = searchParams.get('next');
  return (
    <AuthCard
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <Link
            to={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
            className="font-medium text-slate-900 underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <ErrorAlert error={formError} />}
        <TextField
          label="Name"
          autoComplete="name"
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.password?.message}
          {...form.register('password')}
        />
        <Button type="submit" isPending={registerUser.isPending} pendingLabel="Creating account…">
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
