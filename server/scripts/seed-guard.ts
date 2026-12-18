import { DEMO_DEV_PASSWORDS } from './demo-seed.js';

// What stops `npm run seed` from wiping or filling the wrong database.

const PLACEHOLDER_PASSWORD = 'change-me';
const LOCAL_HOST = /^(localhost|127(\.\d+){3}|\[::1\])(:\d+)?$/i;

/** A refusal with a reason for the person running the command, not a crash. */
export class SeedRefused extends Error {}

export interface SeedTarget {
  /** Database name and host, without the user name and password: safe to print. */
  label: string;
  /** Whether every host is this machine. Anything else is treated as production. */
  isLocal: boolean;
}

/** Which database a connection string points at. */
export function seedTarget(uri: string): SeedTarget {
  // Everything up to the last "@" is the user name and password.
  const match = /^mongodb(?:\+srv)?:\/\/(?:.*@)?([^/?]*)(?:\/([^?]*))?/.exec(uri);
  const hosts = match?.[1] ?? '';
  const database = match?.[2] || 'test'; // MongoDB's default when the URI names none
  return {
    label: `"${database}" on ${hosts}`,
    isLocal: hosts.split(',').every((host) => LOCAL_HOST.test(host)),
  };
}

interface SeedRequest {
  target: SeedTarget;
  nodeEnv: string;
  allowProd: boolean;
  adminPassword: string | undefined;
  responderPassword: string | undefined;
}

/** Decides the two demo passwords, or explains why the seed must not run. */
export function choosePasswords({
  target,
  nodeEnv,
  allowProd,
  adminPassword,
  responderPassword,
}: SeedRequest): { admin: string; responder: string } {
  if (!allowProd) {
    if (nodeEnv === 'production') {
      throw new SeedRefused('NODE_ENV is production. Pass --allow-prod if you really mean it.');
    }
    // NODE_ENV alone isn't enough: a MONGODB_URI left over in the terminal from seeding the live
    // site would send a "local" --reset there.
    if (!target.isLocal) {
      throw new SeedRefused(
        `${target.label} is not on this machine. Pass --allow-prod if you really mean it.`,
      );
    }
    return {
      admin: adminPassword ?? DEMO_DEV_PASSWORDS.admin,
      responder: responderPassword ?? DEMO_DEV_PASSWORDS.responder,
    };
  }

  // A real deployment never gets the passwords published for local demos.
  if (!adminPassword || !responderPassword) {
    throw new SeedRefused('--allow-prod needs SEED_ADMIN_PASSWORD and SEED_RESPONDER_PASSWORD.');
  }
  const unsafe = new Set<string>([PLACEHOLDER_PASSWORD, ...Object.values(DEMO_DEV_PASSWORDS)]);
  if (unsafe.has(adminPassword) || unsafe.has(responderPassword)) {
    throw new SeedRefused('use your own passwords, not the placeholder or the local demo ones.');
  }
  return { admin: adminPassword, responder: responderPassword };
}
