import { z } from 'zod';
import { idParamsSchema } from '../../lib/schemas.js';
import { SERVICE_TIERS } from './service.model.js';

// The slug keeps letters, digits and combining marks; requiring a real letter or digit means a
// name made only of punctuation or marks is rejected rather than getting an odd or empty slug.
const nameSchema = z
  .string()
  .trim()
  .min(2, { error: 'Use at least 2 characters' })
  .max(60, { error: 'Use at most 60 characters' })
  .refine((name) => /[\p{L}\p{N}]/u.test(name), { error: 'Use at least one letter or number' });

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
