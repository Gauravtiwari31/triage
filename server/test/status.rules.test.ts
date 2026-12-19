import { describe, expect, it } from 'vitest';
import type { OpenIncident } from '../src/modules/incidents/incidents.service.js';
import { buildStatusPage } from '../src/modules/status/status.rules.js';

const NOW = new Date('2026-12-13T10:00:00.000Z');
const PAYMENTS = { id: 'payments', name: 'Payments API' };
const SEARCH = { id: 'search', name: 'Search API' };

function open(overrides: Partial<OpenIncident>): OpenIncident {
  return {
    number: 1,
    title: 'Something is broken',
    severity: 'SEV3',
    status: 'investigating',
    serviceIds: [PAYMENTS.id],
    startedAt: new Date('2026-12-13T09:00:00.000Z'),
    publicUpdates: [],
    ...overrides,
  };
}

describe('buildStatusPage', () => {
  it('is operational with no open incidents, and with no services at all', () => {
    expect(buildStatusPage([PAYMENTS], [], NOW)).toEqual({
      overall: 'operational',
      services: [{ name: 'Payments API', status: 'operational' }],
      activeIncidents: [],
      generatedAt: '2026-12-13T10:00:00.000Z',
    });
    expect(buildStatusPage([], [], NOW).overall).toBe('operational');
  });

  it.each([
    ['SEV1', 'major_outage'],
    ['SEV2', 'partial_outage'],
    ['SEV3', 'degraded_performance'],
  ] as const)('shows an open %s as %s', (severity, status) => {
    const page = buildStatusPage([PAYMENTS, SEARCH], [open({ severity })], NOW);

    expect(page.overall).toBe(status);
    expect(page.services).toEqual([
      { name: 'Payments API', status },
      { name: 'Search API', status: 'operational' },
    ]);
    expect(page.activeIncidents[0]?.impact).toBe(status);
  });

  it('never shows a SEV4, which is internal', () => {
    const page = buildStatusPage([PAYMENTS], [open({ severity: 'SEV4' })], NOW);

    expect(page.overall).toBe('operational');
    expect(page.activeIncidents).toEqual([]);
  });

  it('takes the worst incident per service and the worst service overall, in any order', () => {
    const incidents = [
      open({ number: 1, severity: 'SEV3', serviceIds: [PAYMENTS.id, SEARCH.id] }),
      open({ number: 2, severity: 'SEV1' }),
      open({ number: 3, severity: 'SEV2' }),
    ];

    for (const order of [incidents, incidents.toReversed()]) {
      const page = buildStatusPage([PAYMENTS, SEARCH], order, NOW);

      expect(page.overall).toBe('major_outage');
      expect(page.services.map((service) => service.status)).toEqual([
        'major_outage',
        'degraded_performance',
      ]);
    }
  });

  it('lists incidents worst first, then newest first, with their newest update on top', () => {
    const at = (time: string) => new Date(`2026-12-13T${time}:00.000Z`);
    const page = buildStatusPage(
      [PAYMENTS],
      [
        open({ number: 1, startedAt: at('08:00') }),
        open({ number: 2, startedAt: at('09:30') }),
        open({
          number: 3,
          severity: 'SEV1',
          startedAt: at('07:00'),
          publicUpdates: [
            { status: 'identified', message: 'Found it.', at: at('07:20') },
            { status: 'monitoring', message: 'A fix is live.', at: at('07:40') },
          ],
        }),
      ],
      NOW,
    );

    expect(page.activeIncidents.map((incident) => incident.number)).toEqual([3, 2, 1]);
    expect(page.activeIncidents[0]?.updates.map((update) => update.status)).toEqual([
      'monitoring',
      'identified',
    ]);
  });

  it('leaves out archived services, and an incident that lists nothing else', () => {
    // Only Payments is passed in: the caller already dropped the archived ones.
    const page = buildStatusPage(
      [PAYMENTS],
      [
        open({ number: 1, severity: 'SEV1', serviceIds: ['archived'] }),
        open({ number: 2, severity: 'SEV3', serviceIds: ['archived', PAYMENTS.id] }),
      ],
      NOW,
    );

    expect(page.overall).toBe('degraded_performance');
    expect(page.activeIncidents).toHaveLength(1);
    expect(page.activeIncidents[0]).toMatchObject({ number: 2, services: ['Payments API'] });
  });
});
