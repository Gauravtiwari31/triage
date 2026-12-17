import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe } from '../../api/auth';
import { ApiError } from '../../api/http';
import { declareIncident, getIncident } from '../../api/incidents';
import { getServices } from '../../api/services';
import { routes } from '../../app/router';
import { makeIncident, makeService, makeUser } from '../../test/fixtures';
import { renderRoutes } from '../../test/render';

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
  declareIncident: vi.fn<typeof declareIncident>(),
  getIncident: vi.fn<typeof getIncident>(),
}));

const mockedDeclare = vi.mocked(declareIncident);
const service = makeService();
const incident = makeIncident();

async function fillIn() {
  await userEvent.type(await screen.findByLabelText('Title'), incident.title);
  await userEvent.click(screen.getByRole('radio', { name: /SEV2/ }));
  await userEvent.click(await screen.findByRole('checkbox', { name: service.name }));
}

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Declare incident' }));

describe('declare an incident', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset().mockResolvedValue(makeUser());
    vi.mocked(getServices).mockReset().mockResolvedValue([service]);
    vi.mocked(getIncident).mockReset().mockResolvedValue(incident);
    mockedDeclare.mockReset();
  });

  it('asks for what is missing and sends nothing', async () => {
    renderRoutes(routes, '/incidents/new');
    await screen.findByLabelText('Title');
    await submit();

    expect(await screen.findByText('Use at least 5 characters')).toBeInTheDocument();
    expect(screen.getByText('Choose how bad it is')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one service')).toBeInTheDocument();
    expect(mockedDeclare).not.toHaveBeenCalled();
  });

  it('declares it and opens its page', async () => {
    mockedDeclare.mockResolvedValue(incident);
    const { router } = renderRoutes(routes, '/incidents/new');
    await fillIn();
    await submit();

    expect(await screen.findByRole('heading', { name: incident.title })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/incidents/${incident.id}`);
    // No startedAt: the server uses its own clock for "just now".
    expect(mockedDeclare.mock.calls[0]?.[0]).toEqual({
      title: incident.title,
      severity: 'SEV2',
      services: [service.id],
      description: '',
    });
  });

  it('sends the start time as an exact moment, and refuses one in the future', async () => {
    mockedDeclare.mockResolvedValue(incident);
    renderRoutes(routes, '/incidents/new');
    await fillIn();
    const startedAt = screen.getByLabelText('Started at (optional)');

    fireEvent.change(startedAt, { target: { value: '2999-01-01T10:00' } });
    await submit();
    expect(await screen.findByText('The start time cannot be in the future')).toBeInTheDocument();
    expect(mockedDeclare).not.toHaveBeenCalled();

    fireEvent.change(startedAt, { target: { value: '2026-12-10T10:00' } });
    await submit();
    await screen.findByRole('heading', { name: incident.title });
    expect(mockedDeclare.mock.calls[0]?.[0].startedAt).toBe(
      new Date('2026-12-10T10:00').toISOString(),
    );
  });

  it('shows a rejected service on the services field and keeps what was typed', async () => {
    mockedDeclare.mockRejectedValue(
      new ApiError(400, 'INVALID_SERVICE', 'Choose active services.', [
        { path: 'services.0', message: 'This service is archived' },
      ]),
    );
    renderRoutes(routes, '/incidents/new');
    await fillIn();
    await submit();

    expect(await screen.findByText('This service is archived')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue(incident.title);
    expect(screen.getByRole('checkbox', { name: service.name })).toBeChecked();
  });
});
