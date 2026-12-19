import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe } from '../../api/auth';
import { getHealth } from '../../api/health';
import { ApiError } from '../../api/http';
import { listIncidents } from '../../api/incidents';
import { getServices } from '../../api/services';
import { getStatusPage } from '../../api/status';
import { routes } from '../../app/router';
import { makeIncident, makeIncidentPage, makeStatusPage, makeUser } from '../../test/fixtures';
import { renderRoutes } from '../../test/render';
import { DEFAULT_LIST_PARAMS } from '../incidents/list-params';

vi.mock('../../api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/auth')>()),
  getMe: vi.fn<typeof getMe>(),
}));
vi.mock('../../api/health', () => ({ getHealth: vi.fn<typeof getHealth>() }));
vi.mock('../../api/status', () => ({ getStatusPage: vi.fn<typeof getStatusPage>() }));
vi.mock('../../api/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/services')>()),
  getServices: vi.fn<typeof getServices>(),
}));
vi.mock('../../api/incidents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/incidents')>()),
  listIncidents: vi.fn<typeof listIncidents>(),
}));

const mockedList = vi.mocked(listIncidents);
const open = makeIncident();
const resolved = makeIncident({
  id: '675a1c0e9b1e8a0012ab1002',
  number: 41,
  title: 'Search was slow',
  status: 'resolved',
  resolvedAt: '2026-12-17T09:30:00.000Z',
});

describe('dashboard', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset().mockResolvedValue(makeUser());
    vi.mocked(getHealth).mockReset().mockResolvedValue({ status: 'ok', db: 'up' });
    vi.mocked(getServices).mockReset().mockResolvedValue([]);
    vi.mocked(getStatusPage)
      .mockReset()
      .mockResolvedValue(
        makeStatusPage({
          overall: 'partial_outage',
          services: [
            { name: 'Checkout API', status: 'partial_outage' },
            { name: 'Search', status: 'operational' },
          ],
        }),
      );
    mockedList
      .mockReset()
      .mockImplementation(({ status }) =>
        Promise.resolve(makeIncidentPage([status.includes('resolved') ? resolved : open])),
      );
  });

  it('shows open incidents worst first, apart from the resolved ones', async () => {
    renderRoutes(routes, '/');

    const openSection = await screen.findByRole('region', { name: /^Open incidents/ });
    expect(
      await within(openSection).findByRole('heading', { name: 'Open incidents 1' }),
    ).toBeInTheDocument();
    expect(within(openSection).getByRole('link', { name: open.title })).toBeInTheDocument();
    expect(within(openSection).queryByText(resolved.title)).not.toBeInTheDocument();
    const resolvedSection = screen.getByRole('region', { name: /^Resolved incidents/ });
    expect(
      await within(resolvedSection).findByRole('link', { name: resolved.title }),
    ).toBeInTheDocument();
    expect(resolvedSection).toHaveTextContent('Took 1 h 30 min');

    expect(mockedList).toHaveBeenCalledWith({
      ...DEFAULT_LIST_PARAMS,
      status: ['investigating', 'identified', 'monitoring'],
      sort: 'severity',
      limit: 5,
    });
  });

  it('links to the list with the same filters', async () => {
    renderRoutes(routes, '/');

    await userEvent.click(await screen.findByRole('link', { name: 'All open incidents' }));

    expect(await screen.findByRole('heading', { name: 'Incidents' })).toBeInTheDocument();
    expect(screen.getByLabelText('Monitoring')).toBeChecked();
    expect(screen.getByLabelText('Resolved')).not.toBeChecked();
  });

  it('shows each service the way customers see it', async () => {
    renderRoutes(routes, '/');

    const health = await screen.findByRole('region', { name: 'What customers see' });
    expect(await within(health).findByText('Checkout API')).toBeInTheDocument();
    const [checkout, search] = within(health).getAllByRole('listitem');
    expect(checkout).toHaveTextContent('Checkout APIPartial outage');
    expect(search).toHaveTextContent('SearchOperational');
  });

  it('keeps the rest of the page when one part fails to load', async () => {
    vi.mocked(getStatusPage).mockRejectedValue(
      new ApiError(503, 'UNAVAILABLE', 'The database is unavailable.'),
    );
    renderRoutes(routes, '/');

    expect(await screen.findByRole('alert')).toHaveTextContent('The database is unavailable.');
    expect(await screen.findByRole('link', { name: open.title })).toBeInTheDocument();
  });
});
