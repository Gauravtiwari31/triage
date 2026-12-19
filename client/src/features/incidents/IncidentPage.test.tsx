import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe } from '../../api/auth';
import { ApiError } from '../../api/http';
import { acknowledgeIncident, addNote, editIncident, getIncident } from '../../api/incidents';
import { routes } from '../../app/router';
import { makeIncident, makeTimelineEntry, makeUser } from '../../test/fixtures';
import { renderRoutes } from '../../test/render';

vi.mock('../../api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/auth')>()),
  getMe: vi.fn<typeof getMe>(),
}));
vi.mock('../../api/incidents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/incidents')>()),
  getIncident: vi.fn<typeof getIncident>(),
  acknowledgeIncident: vi.fn<typeof acknowledgeIncident>(),
  addNote: vi.fn<typeof addNote>(),
  editIncident: vi.fn<typeof editIncident>(),
}));

const mockedGet = vi.mocked(getIncident);
const mockedAcknowledge = vi.mocked(acknowledgeIncident);
const mockedAddNote = vi.mocked(addNote);
const mockedEdit = vi.mocked(editIncident);

const incident = makeIncident();
const declared = makeTimelineEntry();
const note = makeTimelineEntry({
  id: 'n1',
  type: 'note',
  message: 'Rolled back the last deploy',
  at: '2026-12-17T08:20:00.000Z',
});
const identified = makeTimelineEntry({
  id: 's1',
  type: 'status_change',
  visibility: 'public',
  from: 'investigating',
  to: 'identified',
  message: 'We found the cause',
  at: '2026-12-17T08:30:00.000Z',
});

const openPage = () => renderRoutes(routes, `/incidents/${incident.id}`);

describe('incident page', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset().mockResolvedValue(makeUser());
    mockedGet.mockReset().mockResolvedValue(incident);
    mockedAcknowledge.mockReset();
    mockedAddNote.mockReset();
    mockedEdit.mockReset();
  });

  it('shows the incident, with the newest timeline entry first and public ones marked', async () => {
    mockedGet.mockResolvedValue(makeIncident({ timeline: [declared, note, identified] }));
    openPage();

    expect(await screen.findByRole('heading', { name: incident.title })).toBeInTheDocument();
    expect(screen.getByText('INC-0042')).toBeInTheDocument();
    const timeline = screen.getByRole('region', { name: 'Timeline' });
    const [latest, middle, first] = within(timeline).getAllByRole('listitem');
    expect(latest).toHaveTextContent('Gaurav moved it from Investigating to Identified Public');
    expect(latest).toHaveTextContent('We found the cause');
    expect(middle).toHaveTextContent('Gaurav added a note');
    expect(middle).toHaveTextContent('Rolled back the last deploy');
    expect(middle).not.toHaveTextContent('Public');
    expect(first).toHaveTextContent('Gaurav declared the incident');
  });

  it.each([
    [404, 'NOT_FOUND'],
    [400, 'INVALID_ID'],
  ])('says "not found" for a %i %s', async (status, code) => {
    mockedGet.mockRejectedValue(new ApiError(status, code, 'No.'));
    openPage();

    expect(await screen.findByText('Incident not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('acknowledges once, then shows how long that took', async () => {
    mockedAcknowledge.mockResolvedValue(
      makeIncident({
        acknowledgedAt: '2026-12-17T08:12:00.000Z',
        commander: { id: 'u2', name: 'Asha' },
        version: 2,
      }),
    );
    openPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Acknowledge' }));

    expect(await screen.findByText('After 12 min')).toBeInTheDocument();
    expect(screen.getByText('Asha')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
  });

  it('keeps a note that could not be saved, and clears it once it is', async () => {
    mockedAddNote.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Cannot reach it.'));
    openPage();

    const field = await screen.findByLabelText('Add a note');
    await userEvent.type(field, 'Rolled back the last deploy');
    await userEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach it.');
    expect(field).toHaveValue('Rolled back the last deploy');

    mockedAddNote.mockResolvedValue(note);
    mockedGet.mockResolvedValue(makeIncident({ timeline: [declared, note], version: 2 }));
    await userEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(await screen.findByText('Rolled back the last deploy', { selector: 'p' })).toBeVisible();
    expect(field).toHaveValue('');
  });

  describe('editing', () => {
    async function openDialog() {
      openPage();
      await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
      return screen.getByRole('dialog', { name: 'Edit incident' });
    }
    const save = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    it('sends only what changed, with the version it was based on', async () => {
      mockedEdit.mockResolvedValue(makeIncident({ severity: 'SEV1', version: 2 }));
      const dialog = await openDialog();
      await userEvent.selectOptions(within(dialog).getByLabelText('Severity'), 'SEV1');
      await save();

      expect(await screen.findByText('Changes saved')).toBeInTheDocument();
      expect(mockedEdit).toHaveBeenCalledExactlyOnceWith(incident.id, {
        expectedVersion: 1,
        severity: 'SEV1',
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('on a conflict keeps the edits, takes in the newer version and can save again', async () => {
      mockedEdit.mockRejectedValueOnce(
        new ApiError(409, 'VERSION_CONFLICT', 'Someone else changed it.', [], 'req-9'),
      );
      const dialog = await openDialog();
      const title = within(dialog).getByLabelText('Title');
      await userEvent.clear(title);
      await userEvent.type(title, 'Card payments fail');

      // Meanwhile a teammate raises the severity.
      mockedGet.mockResolvedValue(makeIncident({ severity: 'SEV1', version: 5 }));
      await save();

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Someone else changed this incident while you were editing.',
      );
      expect(title).toHaveValue('Card payments fail');
      expect(within(dialog).getByLabelText('Severity')).toHaveValue('SEV1');

      mockedEdit.mockResolvedValue(makeIncident({ title: 'Card payments fail', version: 6 }));
      await save();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      // The teammate's severity is not in here, so it can't be undone by accident.
      expect(mockedEdit).toHaveBeenLastCalledWith(incident.id, {
        expectedVersion: 5,
        title: 'Card payments fail',
      });
    });

    it('locks the severity of a resolved incident but still saves the rest', async () => {
      const resolved = makeIncident({
        status: 'resolved',
        acknowledgedAt: '2026-12-17T08:12:00.000Z',
        resolvedAt: '2026-12-17T09:30:00.000Z',
      });
      mockedGet.mockResolvedValue(resolved);
      mockedEdit.mockResolvedValue(resolved);
      const dialog = await openDialog();

      expect(within(dialog).getByLabelText('Severity')).toBeDisabled();
      await userEvent.type(within(dialog).getByLabelText('Description'), 'Bad deploy');
      await save();

      await waitFor(() =>
        expect(mockedEdit).toHaveBeenCalledWith(incident.id, {
          expectedVersion: 1,
          description: 'Bad deploy',
        }),
      );
      expect(screen.getByText('Resolved in 1 h 30 min')).toBeInTheDocument();
    });
  });
});
