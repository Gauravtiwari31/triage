import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe } from '../../api/auth';
import { ApiError } from '../../api/http';
import { listIncidents } from '../../api/incidents';
import { getServices } from '../../api/services';
import { routes } from '../../app/router';
import { makeIncident, makeIncidentPage, makeService, makeUser } from '../../test/fixtures';
import { renderRoutes } from '../../test/render';
import { DEFAULT_LIST_PARAMS } from './list-params';

vi.mock('../../api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/auth')>()),
  getMe: vi.fn<typeof getMe>(),
}));
vi.mock('../../api/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/services')>()),
  getServices: vi.fn<typeof getServices>(),
}));
vi.mock('../../api/incidents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/incidents')>()),
  listIncidents: vi.fn<typeof listIncidents>(),
}));

const mockedList = vi.mocked(listIncidents);
const checkout = makeService();
const incident = makeIncident();

/** What the page last asked the API for. */
const lastAsked = () => mockedList.mock.lastCall?.[0];

describe('incidents page', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset().mockResolvedValue(makeUser());
    vi.mocked(getServices).mockReset().mockResolvedValue([checkout]);
    mockedList.mockReset().mockResolvedValue(makeIncidentPage([incident]));
  });

  it('lists incidents, each linking to its page', async () => {
    renderRoutes(routes, '/incidents');

    const link = await screen.findByRole('link', { name: incident.title });
    expect(link).toHaveAttribute('href', `/incidents/${incident.id}`);
    const results = within(screen.getByRole('region', { name: 'Results' }));
    for (const text of ['INC-0042', 'SEV2', 'Investigating', 'Checkout API', '1 incident']) {
      expect(results.getByText(text)).toBeInTheDocument();
    }
    expect(lastAsked()).toEqual(DEFAULT_LIST_PARAMS);
  });

  it('opens a shared link with its filters applied and shown', async () => {
    renderRoutes(
      routes,
      `/incidents?status=investigating,identified&severity=SEV1&service=${checkout.id}&q=timeout&sort=severity`,
    );

    await screen.findByRole('link', { name: incident.title });
    expect(lastAsked()).toEqual({
      ...DEFAULT_LIST_PARAMS,
      status: ['investigating', 'identified'],
      severity: ['SEV1'],
      service: checkout.id,
      q: 'timeout',
      sort: 'severity',
    });
    expect(screen.getByLabelText('Investigating')).toBeChecked();
    expect(screen.getByLabelText('Resolved')).not.toBeChecked();
    expect(screen.getByLabelText('SEV1')).toBeChecked();
    expect(screen.getByLabelText('Search')).toHaveValue('timeout');
    await waitFor(() =>
      expect(screen.getByLabelText('Service')).toHaveDisplayValue('Checkout API'),
    );
    expect(screen.getByLabelText('Sort by')).toHaveDisplayValue('Most severe first');
  });

  it('puts a new filter in the address and starts from the first page', async () => {
    mockedList.mockResolvedValue(makeIncidentPage([incident], { total: 45 }));
    const { router } = renderRoutes(routes, '/incidents?page=3');
    await screen.findByText('Page 3 of 3');

    await userEvent.click(screen.getByLabelText('SEV2'));

    expect(router.state.location.search).toBe('?severity=SEV2');
    expect(lastAsked()).toEqual({ ...DEFAULT_LIST_PARAMS, severity: ['SEV2'], page: 1 });
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
  });

  it('searches on Enter, and Back undoes it in the list and in the box', async () => {
    const { router } = renderRoutes(routes, '/incidents');
    await screen.findByRole('link', { name: incident.title });

    await userEvent.type(screen.getByLabelText('Search'), ' inc-42 ');
    expect(mockedList).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Enter}');

    expect(lastAsked()?.q).toBe('inc-42');
    expect(router.state.location.search).toBe('?q=inc-42');
    await router.navigate(-1);
    await waitFor(() => expect(screen.getByLabelText('Search')).toHaveValue(''));
  });

  it('turns pages and keeps the filters', async () => {
    mockedList.mockResolvedValue(makeIncidentPage([incident], { total: 25 }));
    renderRoutes(routes, '/incidents?severity=SEV2');
    await screen.findByText('Page 1 of 2');
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    expect(lastAsked()).toEqual({ ...DEFAULT_LIST_PARAMS, severity: ['SEV2'], page: 2 });
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('tells "no matches" from "no incidents yet", and clears the filters', async () => {
    mockedList.mockResolvedValue(makeIncidentPage([]));
    const { router } = renderRoutes(routes, '/incidents?q=nothing&sort=severity');

    expect(await screen.findByText('No incidents match these filters')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByText('No incidents yet')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?sort=severity');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('offers a way back from a page past the end', async () => {
    mockedList.mockResolvedValueOnce(makeIncidentPage([], { page: 9, total: 25 }));
    const { router } = renderRoutes(routes, '/incidents?page=9');

    await userEvent.click(await screen.findByRole('button', { name: 'Go to the first page' }));

    expect(router.state.location.search).toBe('');
    expect(await screen.findByRole('link', { name: incident.title })).toBeInTheDocument();
  });

  it('shows a failed load with its request id, and tries again', async () => {
    mockedList.mockRejectedValueOnce(
      new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong.', [], 'req-7'),
    );
    renderRoutes(routes, '/incidents');

    expect(await screen.findByRole('alert')).toHaveTextContent('req-7');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: incident.title })).toBeInTheDocument();
  });

  it('puts the worst open incidents on the dashboard', async () => {
    renderRoutes(routes, '/');

    expect(await screen.findByRole('heading', { name: 'Open incidents (1)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: incident.title })).toBeInTheDocument();
    expect(lastAsked()).toEqual({
      ...DEFAULT_LIST_PARAMS,
      status: ['investigating', 'identified', 'monitoring'],
      sort: 'severity',
      limit: 5,
    });
    await userEvent.click(screen.getByRole('link', { name: 'See all open incidents' }));
    expect(await screen.findByRole('heading', { name: 'Incidents' })).toBeInTheDocument();
    expect(screen.getByLabelText('Resolved')).not.toBeChecked();
    expect(screen.getByLabelText('Monitoring')).toBeChecked();
  });
});
