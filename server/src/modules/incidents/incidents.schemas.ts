import { z } from 'zod';
import { clock } from '../../lib/clock.js';
import { idParamsSchema, objectIdSchema } from '../../lib/schemas.js';
import { SEVERITIES } from './incident.model.js';

const MAX_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000;
// A browser clock can run slightly ahead of the server's.
const CLOCK_SKEW_MS = 60 * 1000;

export const createIncidentSchemas = {
  body: z.strictObject({
    title: z
      .string({ error: 'Enter a title' })
      .trim()
      .min(5, { error: 'Use at least 5 characters' })
      .max(120, { error: 'Use at most 120 characters' }),
    severity: z.enum(SEVERITIES, { error: 'Choose SEV1, SEV2, SEV3 or SEV4' }),
    services: z
      .array(objectIdSchema, { error: 'Choose at least one service' })
      .min(1, { error: 'Choose at least one service' })
      .max(10, { error: 'Choose at most 10 services' })
      .refine((ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length, {
        error: 'List each service only once',
      }),
    startedAt: z.iso
      .datetime({ offset: true, error: 'Use an ISO 8601 date and time' })
      .transform((value) => new Date(value))
      .refine((date) => date.getTime() <= clock.now().getTime() + CLOCK_SKEW_MS, {
        error: 'The start time cannot be in the future',
      })
      .refine((date) => date.getTime() >= clock.now().getTime() - MAX_BACKDATE_MS, {
        error: 'The start time can be at most 30 days ago',
      })
      .optional(),
    description: z.string().trim().max(5000, { error: 'Use at most 5000 characters' }).optional(),
  }),
};

export const incidentIdSchemas = { params: idParamsSchema };

export type CreateIncidentInput = z.output<typeof createIncidentSchemas.body>;
