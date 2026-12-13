import { useQuery } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe, type User } from '../../api/auth';
import { ApiError } from '../../api/http';
import { renderRoutes } from '../../test/render';
import { RequireAuth } from './RequireAuth';

vi.mock('../../api/auth', () => ({ getMe: vi.fn<typeof getMe>() }));
const mockedGetMe = vi.mocked(getMe);

const user: User = {
  id: '675a1c0e9b1e8a0012ab34cd',
  name: 'Gaurav',
  email: 'gaurav@example.com',
  role: 'responder',
  createdAt: '2026-12-11T10:00:00.000Z',
};

function LocationProbe() {
  const location = useLocation();
  return <p>At {`${location.pathname}${location.search}`}</p>;
}

function PageWhoseRequestFindsTheSessionGone() {
  useQuery({
    queryKey: ['incidents'],
    queryFn: () =>
      Promise.reject(new ApiError(401, 'UNAUTHENTICATED', 'Your session has expired.')),
  });
  return <p>Incidents page</p>;
}

function renderGuarded(initialEntry: string, page = <p>Incidents page</p>) {
  return renderRoutes(
    [
      { element: <RequireAuth />, children: [{ path: '/incidents', element: page }] },
      { path: '/login', element: <LocationProbe /> },
    ],
    initialEntry,
  );
}

describe('RequireAuth', () => {
  beforeEach(() => {
    mockedGetMe.mockReset();
  });

  it('shows the page to a signed-in user', async () => {
    mockedGetMe.mockResolvedValue(user);

    renderGuarded('/incidents');

    expect(await screen.findByText('Incidents page')).toBeInTheDocument();
  });

  it('sends a signed-out visitor to /login, remembering the page and its filters', async () => {
    mockedGetMe.mockResolvedValue(null);

    renderGuarded('/incidents?status=open');

    expect(
      await screen.findByText('At /login?next=%2Fincidents%3Fstatus%3Dopen'),
    ).toBeInTheDocument();
  });

  it('signs the user out everywhere when any request finds the session expired', async () => {
    mockedGetMe.mockResolvedValue(user);

    renderGuarded('/incidents', <PageWhoseRequestFindsTheSessionGone />);

    expect(await screen.findByText('At /login?next=%2Fincidents')).toBeInTheDocument();
  });
});
