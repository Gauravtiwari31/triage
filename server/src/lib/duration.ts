const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86_400 } as const;
type Unit = keyof typeof UNIT_SECONDS;

/** Matches durations like `90s`, `15m`, `24h`, `7d`. */
export const DURATION_PATTERN = /^(\d+)([smhd])$/;

function isUnit(value: string): value is Unit {
  return Object.hasOwn(UNIT_SECONDS, value);
}

/** Converts a duration such as `24h` to seconds. Throws on anything else. */
export function durationToSeconds(duration: string): number {
  const [, amount, unit] = DURATION_PATTERN.exec(duration) ?? [];
  if (amount === undefined || unit === undefined || !isUnit(unit)) {
    throw new Error(`Invalid duration "${duration}". Use a number followed by s, m, h or d.`);
  }
  return Number(amount) * UNIT_SECONDS[unit];
}
