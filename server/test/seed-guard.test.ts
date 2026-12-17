import { describe, expect, it } from 'vitest';
import { DEMO_DEV_PASSWORDS } from '../scripts/demo-seed.js';
import { choosePasswords, SeedRefused, seedTarget } from '../scripts/seed-guard.js';

const LOCAL = 'mongodb://127.0.0.1:27017/triage';
// Made up: a reserved example host and a placeholder password, shaped like an Atlas address.
const REMOTE = 'mongodb+srv://user:password@cluster0.example.com/triage?retryWrites=true';

/** Runs choosePasswords with safe defaults and returns the refusal, if any. */
function refusal(options: Partial<Parameters<typeof choosePasswords>[0]>): string {
  try {
    choosePasswords({
      target: seedTarget(LOCAL),
      nodeEnv: 'development',
      allowProd: false,
      adminPassword: undefined,
      responderPassword: undefined,
      ...options,
    });
  } catch (error) {
    return error instanceof SeedRefused ? error.message : `not a SeedRefused: ${String(error)}`;
  }
  return 'allowed';
}

describe('seedTarget', () => {
  it.each([
    [LOCAL, true, '"triage" on 127.0.0.1:27017'],
    ['mongodb://localhost/triage', true, '"triage" on localhost'],
    ['mongodb://[::1]:27017/triage', true, '"triage" on [::1]:27017'],
    ['mongodb://127.0.0.1:50203/', true, '"test" on 127.0.0.1:50203'],
    [REMOTE, false, '"triage" on cluster0.example.com'],
    ['mongodb://localhost.example.com/triage', false, '"triage" on localhost.example.com'],
    // A replica set counts as local only when every member is.
    ['mongodb://localhost:1,db.example.com:2/a', false, '"a" on localhost:1,db.example.com:2'],
    // "localhost" here is the user name, not the host.
    ['mongodb://localhost:27017@db.example.com/a', false, '"a" on db.example.com'],
  ])('%s → local: %s', (uri, isLocal, label) => {
    expect(seedTarget(uri)).toEqual({ isLocal, label });
  });

  it('never prints credentials, even when the password was not URL-encoded', () => {
    const { label } = seedTarget('mongodb://admin:p@ss/w0rd@db.example.com/triage');

    expect(label).toBe('"triage" on db.example.com');
  });
});

describe('choosePasswords', () => {
  it('uses the published demo passwords for a local database', () => {
    const passwords = choosePasswords({
      target: seedTarget(LOCAL),
      nodeEnv: 'development',
      allowProd: false,
      adminPassword: undefined,
      responderPassword: 'my-own-password',
    });

    expect(passwords).toEqual({ admin: DEMO_DEV_PASSWORDS.admin, responder: 'my-own-password' });
  });

  it('refuses a database on another machine without --allow-prod (BUG-08)', () => {
    expect(refusal({ target: seedTarget(REMOTE) })).toBe(
      '"triage" on cluster0.example.com is not on this machine. Pass --allow-prod if you really mean it.',
    );
  });

  it('refuses NODE_ENV=production without --allow-prod, even for a local database', () => {
    expect(refusal({ nodeEnv: 'production' })).toContain('NODE_ENV is production');
  });

  it('needs real passwords with --allow-prod', () => {
    const own = { adminPassword: 'own-admin-pass', responderPassword: 'own-responder-pass' };
    const production = { target: seedTarget(REMOTE), allowProd: true };

    expect(refusal({ ...production })).toContain('needs SEED_ADMIN_PASSWORD');
    expect(refusal({ ...production, ...own, responderPassword: undefined })).toContain('needs');
    expect(refusal({ ...production, ...own, adminPassword: 'change-me' })).toContain('your own');
    expect(
      refusal({ ...production, ...own, responderPassword: DEMO_DEV_PASSWORDS.responder }),
    ).toContain('your own');
    expect(refusal({ ...production, ...own })).toBe('allowed');
  });
});
