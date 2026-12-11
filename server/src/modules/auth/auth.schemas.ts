import { z } from 'zod';

// bcrypt only looks at the first 72 bytes of a password; longer ones would be silently cut.
const MAX_PASSWORD_BYTES = 72;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: 'Enter a valid email address' }));

const newPasswordSchema = z
  .string()
  .min(8, { error: 'Use at least 8 characters' })
  .refine((password) => Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES, {
    error: 'Use at most 72 bytes (about 72 plain characters)',
  });

export const registerSchemas = {
  body: z.strictObject({
    name: z
      .string()
      .trim()
      .min(2, { error: 'Use at least 2 characters' })
      .max(60, { error: 'Use at most 60 characters' }),
    email: emailSchema,
    password: newPasswordSchema,
  }),
};

export const loginSchemas = {
  body: z.strictObject({
    email: emailSchema,
    password: z.string().min(1, { error: 'Enter your password' }).max(1024),
  }),
};

export type RegisterInput = z.output<typeof registerSchemas.body>;
export type LoginInput = z.output<typeof loginSchemas.body>;
