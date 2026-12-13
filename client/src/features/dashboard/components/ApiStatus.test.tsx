import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getHealth } from '../../../api/health';
import { ApiError } from '../../../api/http';
import { renderWithProviders } from '../../../test/render';
import { ApiStatus } from './ApiStatus';

vi.mock('../../../api/health', () => ({ getHealth: vi.fn<typeof getHealth>() }));
const mockedGetHealth = vi.mocked(getHealth);

describe('ApiStatus', () => {
  beforeEach(() => {
    mockedGetHealth.mockReset();
  });

  it('shows the API as online when the health check passes', async () => {
    mockedGetHealth.mockResolvedValue({ status: 'ok', db: 'up' });

    renderWithProviders(<ApiStatus />);

    expect(await screen.findByText('API online · database up')).toBeInTheDocument();
  });

  it('shows the error, its request ID and a working retry when the health check fails', async () => {
    mockedGetHealth
      .mockRejectedValueOnce(
        new ApiError(503, 'DB_UNAVAILABLE', 'Database unavailable', [], 'req-9'),
      )
      .mockResolvedValueOnce({ status: 'ok', db: 'up' });

    renderWithProviders(<ApiStatus />);

    expect(await screen.findByText('API unreachable')).toBeInTheDocument();
    expect(screen.getByText('Database unavailable')).toBeInTheDocument();
    expect(screen.getByText('Request ID: req-9')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('API online · database up')).toBeInTheDocument();
    expect(mockedGetHealth).toHaveBeenCalledTimes(2);
  });
});
