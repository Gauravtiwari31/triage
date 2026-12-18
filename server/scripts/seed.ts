import { parseArgs } from 'node:util';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../src/db/mongoose.js';
import { clearDatabase, DEMO_USERS, isDatabaseEmpty, seedDemoData } from './demo-seed.js';
import { choosePasswords, SeedRefused, seedTarget } from './seed-guard.js';

// npm run seed -- [--reset] [--allow-prod]
//   --reset       wipe users, services, incidents and counters first (a non-empty database is refused)
//   --allow-prod  seed a real deployment. Required for any database that isn't on this machine, and
//                 when NODE_ENV=production. The demo passwords then must come from
//                 SEED_ADMIN_PASSWORD and SEED_RESPONDER_PASSWORD.

const passwordSchema = z.string().min(8, { error: 'must be at least 8 characters' }).optional();

const seedEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z
    .string({ error: 'is required' })
    .regex(/^mongodb(\+srv)?:\/\//, { error: 'must start with mongodb:// or mongodb+srv://' }),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  SEED_ADMIN_PASSWORD: passwordSchema,
  SEED_RESPONDER_PASSWORD: passwordSchema,
});

async function main(): Promise<void> {
  const { values: flags } = parseArgs({
    options: {
      reset: { type: 'boolean', default: false },
      'allow-prod': { type: 'boolean', default: false },
    },
  });

  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new SeedRefused(
      parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; '),
    );
  }
  const env = parsed.data;
  const target = seedTarget(env.MONGODB_URI);
  const passwords = choosePasswords({
    target,
    nodeEnv: env.NODE_ENV,
    allowProd: flags['allow-prod'],
    adminPassword: env.SEED_ADMIN_PASSWORD,
    responderPassword: env.SEED_RESPONDER_PASSWORD,
  });

  await connectDatabase(env.MONGODB_URI);
  try {
    if (!(await isDatabaseEmpty())) {
      if (!flags.reset) {
        throw new SeedRefused(`${target.label} already has data. Pass --reset to wipe it first.`);
      }
      await clearDatabase();
      console.log(`Wiped users, services, incidents and counters in ${target.label}.`);
    }

    const summary = await seedDemoData({
      adminPassword: passwords.admin,
      responderPassword: passwords.responder,
      bcryptRounds: env.BCRYPT_ROUNDS,
      now: new Date(),
    });
    console.log(
      `Seeded ${summary.users} users, ${summary.services} services and ${summary.incidents} incidents (${summary.openIncidents} open) in ${target.label}.`,
    );
    const source = (fromEnv: string | undefined, variable: string) =>
      fromEnv ? `password from ${variable}` : 'demo password from the README';
    console.log(
      `Admin:     ${DEMO_USERS.admin.email} (${source(env.SEED_ADMIN_PASSWORD, 'SEED_ADMIN_PASSWORD')})`,
    );
    console.log(
      `Responder: ${DEMO_USERS.responder.email} (${source(env.SEED_RESPONDER_PASSWORD, 'SEED_RESPONDER_PASSWORD')})`,
    );
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error: unknown) => {
  if (error instanceof SeedRefused) {
    console.error(`Seed refused: ${error.message}`);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
});
