import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe } from '../../api/auth';
import { ApiError } from '../../api/http';
import {
  acknowledgeIncident,
  addNote,
  editIncident,
  getIncident,
  transitionIncident,
} from '../../api/incidents';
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
  transitionIncident: vi.fn<typeof transitionIncident>(),
}));

const mockedGet = vi.mocked(getIncident);
const mockedAcknowledge = vi.mocked(acknowledgeIncident);
const mockedAddNote = vi.mocked(addNote);
const mockedEdit = vi.mocked(editIncident);
const mockedTransition = vi.mocked(transitionIncident);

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
    mockedTransition.mockReset();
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

  describe('changing status', () => {
    async function openDialog() {
      openPage();
      await userEvent.click(await screen.findByRole('button', { name: 'Change status' }));
      return screen.getByRole('dialog', { name: 'Change status' });
    }
    // The page button and the dialog's submit button share a name, so this one is scoped.
    const send = (dialog: HTMLElement) =>
      userEvent.click(within(dialog).getByRole('button', { name: 'Change status' }));
    const optionsOf = (select: HTMLElement) =>
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent);

    it.each([
      ['investigating', ['Identified', 'Monitoring', 'Resolved']],
      ['identified', ['Investigating', 'Monitoring', 'Resolved']],
      ['monitoring', ['Investigating', 'Identified', 'Resolved']],
    ] as const)('from %s offers only the moves the lifecycle allows', async (status, allowed) => {
      mockedGet.mockResolvedValue(makeIncident({ status }));
      const dialog = await openDialog();

      expect(optionsOf(within(dialog).getByLabelText('Status'))).toEqual([
        'Choose a status',
        ...allowed,
      ]);
    });

    it('starts with no status chosen, and will not send until one is', async () => {
      const dialog = await openDialog();
      const select = within(dialog).getByLabelText('Status');
      expect(select).toHaveValue('');

      await userEvent.type(within(dialog).getByLabelText('Message'), 'We found the cause');
      await send(dialog);
      expect(
        await within(dialog).findByText('Choose a status', { selector: 'p' }),
      ).toBeInTheDocument();
      expect(mockedTransition).not.toHaveBeenCalled();

      mockedTransition.mockResolvedValue(makeIncident({ status: 'monitoring', version: 2 }));
      await userEvent.selectOptions(select, 'monitoring');
      await send(dialog);

      await waitFor(() =>
        expect(mockedTransition).toHaveBeenCalledExactlyOnceWith(incident.id, {
          expectedVersion: 1,
          to: 'monitoring',
          message: 'We found the cause',
        }),
      );
    });

    it('offers a resolved incident only the reopen, already chosen', async () => {
      mockedGet.mockResolvedValue(
        makeIncident({
          status: 'resolved',
          acknowledgedAt: '2026-12-17T08:12:00.000Z',
          resolvedAt: '2026-12-17T09:30:00.000Z',
        }),
      );
      mockedTransition.mockResolvedValue(makeIncident({ reopenCount: 1, version: 2 }));
      const dialog = await openDialog();

      const select = within(dialog).getByLabelText('Status');
      expect(optionsOf(select)).toEqual(['Investigating (reopen)']);
      expect(select).toHaveValue('investigating');

      // Nothing to choose, so the message alone is enough to send it.
      await userEvent.type(within(dialog).getByLabelText('Message'), 'The same symptoms are back');
      await send(dialog);

      await waitFor(() =>
        expect(mockedTransition).toHaveBeenCalledExactlyOnceWith(incident.id, {
          expectedVersion: 1,
          to: 'investigating',
          message: 'The same symptoms are back',
        }),
      );
      expect(await screen.findByText('Status changed to Investigating')).toBeInTheDocument();
    });

    it('warns that customers will read the message', async () => {
      const dialog = await openDialog();

      expect(within(dialog).getByLabelText('Message')).toHaveAccessibleDescription(
        'Customers will see this on the status page.',
      );
    });

    it('tells a SEV4 instead that only the team sees it, as SEV4 never reaches the page', async () => {
      mockedGet.mockResolvedValue(makeIncident({ severity: 'SEV4' }));
      const dialog = await openDialog();

      const message = within(dialog).getByLabelText('Message');
      expect(message).toHaveAccessibleDescription(
        'SEV4 incidents are not on the status page, so only your team sees this.',
      );
      expect(message).not.toHaveAccessibleDescription(/customers/i);
    });

    it('refuses a message shorter than three characters', async () => {
      const dialog = await openDialog();
      await userEvent.selectOptions(within(dialog).getByLabelText('Status'), 'identified');
      await userEvent.type(within(dialog).getByLabelText('Message'), 'up');
      await send(dialog);

      expect(await within(dialog).findByText('Use at least 3 characters')).toBeInTheDocument();
      expect(mockedTransition).not.toHaveBeenCalled();
    });

    it('sends the move with the version it was based on, says so and closes', async () => {
      mockedTransition.mockResolvedValue(makeIncident({ status: 'identified', version: 2 }));
      const dialog = await openDialog();
      await userEvent.selectOptions(within(dialog).getByLabelText('Status'), 'identified');
      await userEvent.type(within(dialog).getByLabelText('Message'), 'A bad deploy, rolling back');
      await send(dialog);

      expect(await screen.findByText('Status changed to Identified')).toBeInTheDocument();
      expect(mockedTransition).toHaveBeenCalledExactlyOnceWith(incident.id, {
        expectedVersion: 1,
        to: 'identified',
        message: 'A bad deploy, rolling back',
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('on a conflict shows where it went, keeps the message and sends again at the new version', async () => {
      mockedTransition.mockRejectedValueOnce(
        new ApiError(409, 'VERSION_CONFLICT', 'It changed.', [], 'req-9'),
      );
      const dialog = await openDialog();
      const select = within(dialog).getByLabelText('Status');
      await userEvent.selectOptions(select, 'resolved');
      await userEvent.type(within(dialog).getByLabelText('Message'), 'Payments are back');

      // Meanwhile a teammate moves it on.
      mockedGet.mockResolvedValue(makeIncident({ status: 'monitoring', version: 5 }));
      await send(dialog);

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Someone else moved this incident to Monitoring while you were writing.',
      );
      // The dialog follows the incident, so it shows where it actually is now.
      expect(within(dialog).getByText('Monitoring')).toBeInTheDocument();
      // The moves out of Monitoring are different ones, so the choice starts over.
      expect(select).toHaveValue('');
      expect(within(dialog).getByLabelText('Message')).toHaveValue('Payments are back');

      mockedTransition.mockResolvedValue(makeIncident({ status: 'resolved', version: 6 }));
      await userEvent.selectOptions(select, 'resolved');
      await send(dialog);

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(mockedTransition).toHaveBeenLastCalledWith(incident.id, {
        expectedVersion: 5,
        to: 'resolved',
        message: 'Payments are back',
      });
    });

    it('on a conflict from a note alone says so, keeps the choice and sends again (BUG-10)', async () => {
      mockedTransition.mockRejectedValueOnce(
        new ApiError(409, 'VERSION_CONFLICT', 'It changed.', [], 'req-9'),
      );
      const dialog = await openDialog();
      const select = within(dialog).getByLabelText('Status');
      await userEvent.selectOptions(select, 'identified');
      await userEvent.type(within(dialog).getByLabelText('Message'), 'A bad deploy, rolling back');

      // Meanwhile a teammate only adds a note: the version moves on, the status does not.
      mockedGet.mockResolvedValue(makeIncident({ timeline: [declared, note], version: 5 }));
      await send(dialog);

      const alert = await within(dialog).findByRole('alert');
      expect(alert).toHaveTextContent('Someone else updated this incident while you were writing.');
      expect(alert).not.toHaveTextContent(/moved/i);
      // Nothing moved, so the same moves are on offer and the choice already made still stands.
      expect(select).toHaveValue('identified');
      expect(within(dialog).getByLabelText('Message')).toHaveValue('A bad deploy, rolling back');

      mockedTransition.mockResolvedValue(makeIncident({ status: 'identified', version: 6 }));
      await send(dialog);

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(mockedTransition).toHaveBeenLastCalledWith(incident.id, {
        expectedVersion: 5,
        to: 'identified',
        message: 'A bad deploy, rolling back',
      });
    });

    it('shows the server’s reason when it refuses the move', async () => {
      mockedTransition.mockRejectedValue(
        new ApiError(409, 'INVALID_TRANSITION', 'The incident is already identified.', [], 'req-3'),
      );
      const dialog = await openDialog();
      await userEvent.selectOptions(within(dialog).getByLabelText('Status'), 'identified');
      await userEvent.type(within(dialog).getByLabelText('Message'), 'We found the cause');
      await send(dialog);

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'The incident is already identified.',
      );
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });
});
