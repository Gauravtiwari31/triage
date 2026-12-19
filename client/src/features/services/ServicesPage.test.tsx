import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe } from '../../api/auth';
import { ApiError } from '../../api/http';
import { createService, deleteService, getServices, updateService } from '../../api/services';
import { routes } from '../../app/router';
import { makeService, makeUser } from '../../test/fixtures';
import { renderRoutes } from '../../test/render';

vi.mock('../../api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/auth')>()),
  getMe: vi.fn<typeof getMe>(),
}));
vi.mock('../../api/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/services')>()),
  getServices: vi.fn<typeof getServices>(),
  createService: vi.fn<typeof createService>(),
  updateService: vi.fn<typeof updateService>(),
  deleteService: vi.fn<typeof deleteService>(),
}));

const mockedGetServices = vi.mocked(getServices);
const mockedCreate = vi.mocked(createService);
const mockedUpdate = vi.mocked(updateService);
const mockedDelete = vi.mocked(deleteService);

const checkout = makeService();

describe('services page', () => {
  beforeEach(() => {
    vi.mocked(getMe)
      .mockReset()
      .mockResolvedValue(makeUser({ role: 'admin' }));
    mockedGetServices.mockReset().mockResolvedValue([checkout]);
    mockedCreate.mockReset();
    mockedUpdate.mockReset();
    mockedDelete.mockReset();
  });

  it('lets a responder read the catalog but not change it', async () => {
    vi.mocked(getMe).mockResolvedValue(makeUser({ role: 'responder' }));
    renderRoutes(routes, '/services');

    expect(await screen.findByRole('heading', { name: 'Checkout API' })).toBeInTheDocument();
    expect(screen.getByText('Critical tier · Owned by Payments')).toBeInTheDocument();
    for (const name of ['Add service', 'Edit Checkout API', 'Delete Checkout API']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('adds a service and loads the list again', async () => {
    mockedGetServices.mockResolvedValueOnce([]);
    mockedCreate.mockResolvedValue(checkout);
    renderRoutes(routes, '/services');

    expect(await screen.findByText('No services yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add service' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a service' });
    await userEvent.type(within(dialog).getByLabelText('Name'), ' Checkout API ');
    await userEvent.selectOptions(within(dialog).getByLabelText('Tier'), 'Critical');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add service' }));

    expect(await screen.findByText('Checkout API added')).toBeInTheDocument();
    expect(mockedCreate.mock.calls[0]?.[0]).toEqual({
      name: 'Checkout API',
      tier: 'critical',
      ownerTeam: '',
      description: '',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Checkout API' })).toBeInTheDocument();
  });

  it('shows a taken name on the name field and keeps the form open', async () => {
    mockedUpdate.mockRejectedValue(
      new ApiError(409, 'DUPLICATE', 'That name is taken.', [
        { path: 'name', message: 'A service with this name already exists' },
      ]),
    );
    renderRoutes(routes, '/services');

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Checkout API' }));
    const name = screen.getByLabelText('Name');
    expect(name).toHaveValue('Checkout API');
    await userEvent.clear(name);
    await userEvent.type(name, 'Search');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('A service with this name already exists')).toBeInTheDocument();
    expect(name).toHaveValue('Search');
    expect(name).toHaveAttribute('aria-invalid', 'true');
  });

  it('offers to archive a service that incidents use', async () => {
    mockedDelete.mockRejectedValue(
      new ApiError(409, 'SERVICE_IN_USE', 'Incidents list this service.'),
    );
    mockedUpdate.mockResolvedValue({ ...checkout, isArchived: true });
    renderRoutes(routes, '/services');

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Checkout API' }));
    expect(mockedDelete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Incidents list this service.');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Archive instead' }));

    expect(await screen.findByText('Checkout API archived')).toBeInTheDocument();
    expect(mockedUpdate).toHaveBeenCalledExactlyOnceWith(checkout.id, { isArchived: true });
  });

  it('keeps "show archived" in the address and restores from there', async () => {
    const archived = makeService({ id: 'a2', name: 'Old search', isArchived: true });
    mockedGetServices.mockImplementation((includeArchived) =>
      Promise.resolve(includeArchived ? [checkout, archived] : [checkout]),
    );
    mockedUpdate.mockResolvedValue({ ...archived, isArchived: false });
    const { router } = renderRoutes(routes, '/services');
    await screen.findByRole('heading', { name: 'Checkout API' });
    expect(screen.queryByText('Old search')).not.toBeInTheDocument();

    await userEvent.click(screen.getByLabelText('Show archived services'));
    expect(router.state.location.search).toBe('?archived=true');
    await userEvent.click(await screen.findByRole('button', { name: 'Restore Old search' }));

    await waitFor(() => expect(mockedUpdate).toHaveBeenCalledWith('a2', { isArchived: false }));
  });
});
