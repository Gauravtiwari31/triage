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
import { useLogin } from './hooks/useLogin';

const loginFormSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'Enter a valid email address' })),
  password: z.string().min(1, { error: 'Enter your password' }),
});

type LoginForm = z.infer<typeof loginFormSchema>;
const FIELDS = ['email', 'password'] as const;

export function LoginPage() {
  usePageTitle('Sign in');
  const [searchParams] = useSearchParams();
  const login = useLogin();
  const [formError, setFormError] = useState<ApiError | null>(null);
  const form = useForm<LoginForm>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors } = form.formState;

  // On success useLogin() stores the user, and <GuestOnly> moves on to ?next=.
  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    login.mutate(values, {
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
      title="Sign in"
      footer={
        <>
          New here?{' '}
          <Link
            to={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
            className="font-medium text-slate-900 underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <ErrorAlert error={formError} />}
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
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register('password')}
        />
        <Button type="submit" isPending={login.isPending} pendingLabel="Signing in…">
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
