import { describe, expect, it } from 'vitest';
import { formatDuration, formatIncidentNumber, formatOffset, formatRelative } from './format';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatIncidentNumber', () => {
  it('pads to four digits and never cuts a longer number', () => {
    expect(formatIncidentNumber(7)).toBe('INC-0007');
    expect(formatIncidentNumber(12_345)).toBe('INC-12345');
  });
});

describe('formatDuration', () => {
  it.each([
    [59_999, 'under a minute'],
    [MINUTE, '1 min'],
    [2 * HOUR + 5 * MINUTE, '2 h 5 min'],
    [3 * HOUR, '3 h'],
    [DAY - 1, '23 h 59 min'],
    [3 * DAY + 4 * HOUR + 59 * MINUTE, '3 d 4 h'],
    [2 * DAY, '2 d'],
  ])('%i ms is "%s"', (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});

describe('formatOffset', () => {
  it('stamps a moment with how long after the start it was', () => {
    expect(formatOffset(0)).toBe('+0 min');
    expect(formatOffset(6 * MINUTE)).toBe('+6 min');
    expect(formatOffset(DAY + 2 * HOUR)).toBe('+1 d 2 h');
  });
});

describe('formatRelative', () => {
  const now = Date.parse('2026-12-17T12:00:00.000Z');
  const ago = (ms: number) => formatRelative(new Date(now - ms).toISOString(), now);

  it('counts in the largest whole unit', () => {
    expect(ago(59_000)).toBe('just now');
    expect(ago(12 * MINUTE)).toBe('12 min ago');
    expect(ago(HOUR)).toBe('1 h ago');
    expect(ago(47 * HOUR)).toBe('1 d ago');
  });

  it('treats a time slightly ahead of this clock as now', () => {
    expect(ago(-5_000)).toBe('just now');
  });
});
