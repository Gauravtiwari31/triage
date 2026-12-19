import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe, login, logout, register, type User } from '../../api/auth';
import { getHealth } from '../../api/health';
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

const user: User = {
  id: '675a1c0e9b1e8a0012ab34cd',
  name: 'Gaurav',
  email: 'gaurav@example.com',
  role: 'admin',
  createdAt: '2026-12-11T10:00:00.000Z',
};

describe('AppShell', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset().mockResolvedValue(user);
    vi.mocked(logout).mockReset().mockResolvedValue(undefined);
    vi.mocked(listIncidents).mockReset().mockResolvedValue(makeIncidentPage([]));
    vi.mocked(getStatusPage).mockReset().mockResolvedValue(makeStatusPage());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows who is signed in and their role', async () => {
    renderRoutes(routes, '/');

    expect(await screen.findByText('Gaurav')).toBeInTheDocument();
    expect(screen.getByText('admin')).toBeInTheDocument();
  });

  // BUG-02 regression: signing out used to re-render AppShell with no user, which threw
  // inside React Router's error boundary before the redirect won.
  it('signs out to the login page without any render error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderRoutes(routes, '/');

    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(consoleError).not.toHaveBeenCalled();
  });
});
