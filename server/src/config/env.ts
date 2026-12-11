import { z } from 'zod';
import { DURATION_PATTERN } from '../lib/duration.js';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const EXAMPLE_JWT_SECRET = 'replace-with-at-least-32-random-characters';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  MONGODB_URI: z
    .string({ error: 'is required' })
    .regex(/^mongodb(\+srv)?:\/\//, { error: 'must start with mongodb:// or mongodb+srv://' }),
  JWT_SECRET: z
    .string({ error: 'is required' })
    .min(32, { error: 'must be at least 32 characters' })
    .refine((secret) => secret !== EXAMPLE_JWT_SECRET, {
      error: 'is still the placeholder from .env.example; generate a real secret',
    }),
  JWT_TTL: z
    .string()
    .regex(DURATION_PATTERN, { error: 'must look like 30m, 24h or 7d' })
    .default('24h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
});

export type Env = z.infer<typeof envSchema>;

/** Validates the environment once at boot and fails fast, naming every bad variable. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.map(String).join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}
