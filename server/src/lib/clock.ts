/**
 * The server's "now". Code reads the time through here so tests can stub it with
 * `vi.spyOn(clock, 'now')`. Fake timers would also stall the database driver's own timers.
 */
export const clock = {
  now: (): Date => new Date(),
};
