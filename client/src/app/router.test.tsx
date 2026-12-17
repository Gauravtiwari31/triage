import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { getStatusPage } from '../api/status';
import { renderRoutes } from '../test/render';
import { routes } from './router';

vi.mock('../api/status', () => ({ getStatusPage: vi.fn<typeof getStatusPage>() }));

it('shows a plain message, not developer details, when a screen crashes', async () => {
  // React and the router both report the crash on the console, as they should.
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  const brokenAnswer = { overall: 'operational' } as Awaited<ReturnType<typeof getStatusPage>>;
  vi.mocked(getStatusPage).mockResolvedValue(brokenAnswer);
  renderRoutes(routes, '/status');

  expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
  expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  consoleError.mockRestore();
});
