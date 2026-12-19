import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe } from '../../api/auth';
import { ApiError } from '../../api/http';
import { getStatusPage, type StatusPage } from '../../api/status';
import { routes } from '../../app/router';
import { queryKeys } from '../../lib/query-keys';
import { renderRoutes } from '../../test/render';

vi.mock('../../api/auth', () => ({ getMe: vi.fn<typeof getMe>() }));
vi.mock('../../api/status', () => ({ getStatusPage: vi.fn<typeof getStatusPage>() }));
const mockedGetStatusPage = vi.mocked(getStatusPage);

const calm: StatusPage = {
  overall: 'operational',
  services: [{ name: 'Checkout API', status: 'operational' }],
  activeIncidents: [],
  generatedAt: '2026-12-17T12:00:00.000Z',
};

const outage: StatusPage = {
  overall: 'major_outage',
  services: [
    { name: 'Checkout API', status: 'major_outage' },
    { name: 'Search', status: 'operational' },
  ],
  activeIncidents: [
    {
      number: 42,
      title: 'Payments are failing',
      status: 'identified',
      impact: 'major_outage',
      services: ['Checkout API'],
      startedAt: '2026-12-17T11:00:00.000Z',
      updates: [
        { status: 'identified', message: 'A fix is on its way.', at: '2026-12-17T11:30:00.000Z' },
        { status: 'investigating', message: 'We are looking.', at: '2026-12-17T11:10:00.000Z' },
      ],
    },
  ],
  generatedAt: '2026-12-17T12:00:00.000Z',
};

describe('public status page', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset().mockResolvedValue(null);
    mockedGetStatusPage.mockReset();
  });

  it('opens without an account', async () => {
    mockedGetStatusPage.mockResolvedValue(calm);
    const { router } = renderRoutes(routes, '/status');

    expect(await screen.findByText('All systems operational')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/status');
    expect(screen.queryByRole('heading', { name: 'Active incidents' })).not.toBeInTheDocument();
  });

  it('shows each service and the active incident with its newest update first', async () => {
    mockedGetStatusPage.mockResolvedValue(outage);
    renderRoutes(routes, '/status');

    const services = await screen.findByRole('region', { name: 'Services' });
    const [checkout, search] = within(services).getAllByRole('listitem');
    expect(checkout).toHaveTextContent('Checkout APIMajor outage');
    expect(search).toHaveTextContent('SearchOperational');

    const incident = screen.getByRole('article');
    expect(incident).toHaveTextContent('Payments are failing');
    const [latest, earlier] = within(incident).getAllByRole('listitem');
    expect(latest).toHaveTextContent('Identified: A fix is on its way.');
    expect(earlier).toHaveTextContent('Investigating: We are looking.');
  });

  it('shows what went wrong, and loads when Retry works', async () => {
    mockedGetStatusPage.mockRejectedValueOnce(
      new ApiError(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.', [], 'req-7'),
    );
    renderRoutes(routes, '/status');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The database is unavailable.');
    expect(alert).toHaveTextContent('Request ID: req-7');

    mockedGetStatusPage.mockResolvedValue(calm);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('All systems operational')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('never claims everything is fine when a refresh fails', async () => {
    mockedGetStatusPage.mockResolvedValueOnce(calm);
    const { queryClient } = renderRoutes(routes, '/status');
    await screen.findByText('All systems operational');

    mockedGetStatusPage.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'Cannot reach it.'));
    await queryClient.refetchQueries({ queryKey: queryKeys.status });

    expect(await screen.findByText('Last known: all systems operational')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot reach it.');
    expect(screen.queryByText('All systems operational')).not.toBeInTheDocument();
  });
});
