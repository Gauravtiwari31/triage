import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe, login, logout, register, type User } from '../../api/auth';
import { getHealth } from '../../api/health';
import { ApiError } from '../../api/http';
import { listIncidents } from '../../api/incidents';
import { getStatusPage } from '../../api/status';
import { routes } from '../../app/router';
import { makeIncidentPage, makeStatusPage } from '../../test/fixtures';
import { renderRoutes } from '../../test/render';

vi.mock('../../api/auth', () => ({
  getMe: vi.fn<typeof getMe>(),
  login: vi.fn<typeof login>(),
  register: vi.fn<typeof register>(),
  logout: vi.fn<typeof logout>(),
}));
vi.mock('../../api/health', () => ({
  getHealth: vi.fn<typeof getHealth>().mockResolvedValue({ status: 'ok', db: 'up' }),
}));
vi.mock('../../api/incidents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/incidents')>()),
  listIncidents: vi.fn<typeof listIncidents>(),
}));
vi.mock('../../api/status', () => ({ getStatusPage: vi.fn<typeof getStatusPage>() }));

const mockedGetMe = vi.mocked(getMe);
const mockedLogin = vi.mocked(login);
const mockedRegister = vi.mocked(register);

const user: User = {
  id: '675a1c0e9b1e8a0012ab34cd',
  name: 'Gaurav',
  email: 'gaurav@example.com',
  role: 'responder',
  createdAt: '2026-12-11T10:00:00.000Z',
};

describe('login and register pages', () => {
  beforeEach(() => {
    mockedGetMe.mockReset().mockResolvedValue(null);
    mockedLogin.mockReset();
    mockedRegister.mockReset();
    vi.mocked(listIncidents).mockReset().mockResolvedValue(makeIncidentPage([]));
    vi.mocked(getStatusPage).mockReset().mockResolvedValue(makeStatusPage());
  });

  it('shows field errors for an empty form and sends nothing', async () => {
    renderRoutes(routes, '/login');

    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(mockedLogin).not.toHaveBeenCalled();
  });

  it('signs in and lands on the dashboard', async () => {
    mockedLogin.mockResolvedValue(user);
    renderRoutes(routes, '/login');

    await userEvent.type(await screen.findByLabelText('Email'), ' gaurav@example.com ');
    await userEvent.type(screen.getByLabelText('Password'), 'a-long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Gaurav')).toBeInTheDocument();
    expect(mockedLogin.mock.calls[0]?.[0]).toEqual({
      email: 'gaurav@example.com',
      password: 'a-long-enough-password',
    });
  });

  it('keeps what was typed and shows the server message when the credentials are wrong', async () => {
    mockedLogin.mockRejectedValue(
      new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.', [], 'req-42'),
    );
    renderRoutes(routes, '/login');

    await userEvent.type(await screen.findByLabelText('Email'), 'gaurav@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Incorrect email or password.');
    expect(alert).toHaveTextContent('Request ID: req-42');
    expect(screen.getByLabelText('Email')).toHaveValue('gaurav@example.com');
    // Still on the sign-in page: a failed login must not be mistaken for an expired session.
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a taken email next to the email field on register', async () => {
    mockedRegister.mockRejectedValue(
      new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', [
        { path: 'email', message: 'An account with this email already exists' },
      ]),
    );
    renderRoutes(routes, '/register');

    await userEvent.type(await screen.findByLabelText('Name'), 'Gaurav');
    await userEvent.type(screen.getByLabelText('Email'), 'gaurav@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'a-long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends an already signed-in user from /login to the ?next= page', async () => {
    mockedGetMe.mockResolvedValue(user);

    renderRoutes(routes, '/login?next=%2F');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Gaurav')).toBeInTheDocument();
  });
});
