import { z } from 'zod';
import { idParamsSchema } from '../../lib/schemas.js';
import { toSlug } from '../../lib/slug.js';
import { SERVICE_TIERS } from './service.model.js';

// Checked on the slug, not the name: a name of punctuation, lone accents or invisible characters
// has no letter or digit left there, and would be blank on screen or impossible to tell apart.
const nameSchema = z
  .string({ error: 'Enter a name' })
  .trim()
  .min(2, { error: 'Use at least 2 characters' })
  .max(60, { error: 'Use at most 60 characters' })
  .refine((name) => /[\p{L}\p{N}]/u.test(toSlug(name)), {
    error: 'Use at least one letter or number',
  });

const tierSchema = z.enum(SERVICE_TIERS, { error: 'Choose critical, high or standard' });
const descriptionSchema = z.string().trim().max(500, { error: 'Use at most 500 characters' });
const ownerTeamSchema = z.string().trim().max(60, { error: 'Use at most 60 characters' });

export const listServicesSchemas = {
  query: z.strictObject({
    includeArchived: z
      .enum(['true', 'false'], { error: 'Use true or false' })
      .optional()
      .transform((value) => value === 'true'),
    q: z.string().trim().max(100, { error: 'Use at most 100 characters' }).optional(),
  }),
};

export const createServiceSchemas = {
  body: z.strictObject({
    name: nameSchema,
    tier: tierSchema,
    description: descriptionSchema.optional(),
    ownerTeam: ownerTeamSchema.optional(),
  }),
};

export const serviceIdSchemas = { params: idParamsSchema };

export const updateServiceSchemas = {
  params: idParamsSchema,
  body: z
    .strictObject({
      name: nameSchema.optional(),
      tier: tierSchema.optional(),
      description: descriptionSchema.optional(),
      ownerTeam: ownerTeamSchema.optional(),
      isArchived: z.boolean({ error: 'Use true or false' }).optional(),
    })
    .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
      error: 'Send at least one field to change',
    }),
};

export type ListServicesQuery = z.output<typeof listServicesSchemas.query>;
export type CreateServiceInput = z.output<typeof createServiceSchemas.body>;
export type UpdateServiceInput = z.output<typeof updateServiceSchemas.body>;
