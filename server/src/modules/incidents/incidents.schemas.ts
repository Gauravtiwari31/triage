import { z } from 'zod';
import { clock } from '../../lib/clock.js';
import { paginationFields } from '../../lib/pagination.js';
import { idParamsSchema, objectIdSchema } from '../../lib/schemas.js';
import { INCIDENT_SORTS, SEVERITIES, STATUSES } from './incident.model.js';

const MAX_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000;
// A browser clock can run slightly ahead of the server's.
const CLOCK_SKEW_MS = 60 * 1000;

const titleSchema = z
  .string({ error: 'Enter a title' })
  .trim()
  .min(5, { error: 'Use at least 5 characters' })
  .max(120, { error: 'Use at most 120 characters' });
const severitySchema = z.enum(SEVERITIES, { error: 'Choose SEV1, SEV2, SEV3 or SEV4' });
const descriptionSchema = z.string().trim().max(5000, { error: 'Use at most 5000 characters' });

/** The `version` the client last saw; the write is refused if the incident has moved on. */
const expectedVersionSchema = z
  .int({ error: 'Send the version of the incident you last saw' })
  .min(0, { error: 'Send the version of the incident you last saw' });

export const createIncidentSchemas = {
  body: z.strictObject({
    title: titleSchema,
    severity: severitySchema,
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
    description: descriptionSchema.optional(),
  }),
};

export const incidentIdSchemas = { params: idParamsSchema };

/**
 * One of the allowed words, or several separated by commas: `status=investigating,identified`.
 * The words come from the model, so the filter can't drift from what a status may be. A bad
 * entry reports its position (`status.1`), the way a bad service in a new incident does.
 */
function csvOf<const T extends readonly [string, ...string[]]>(values: T, error: string) {
  return z
    .string({ error })
    .transform((value) => value.split(',').map((entry) => entry.trim()))
    .pipe(z.array(z.enum(values, { error })).min(1, { error }));
}

export const listIncidentsSchemas = {
  query: z.strictObject({
    ...paginationFields,
    sort: z
      .enum(INCIDENT_SORTS, {
        error: 'Sort by -startedAt, startedAt, severity, -severity, number or -number',
      })
      .default('-startedAt'),
    status: csvOf(STATUSES, 'Choose investigating, identified, monitoring or resolved').optional(),
    severity: csvOf(SEVERITIES, 'Choose SEV1, SEV2, SEV3 or SEV4').optional(),
    service: objectIdSchema.optional(),
    q: z.string().trim().max(100, { error: 'Use at most 100 characters' }).optional(),
  }),
};

export const updateIncidentSchemas = {
  params: idParamsSchema,
  body: z
    .strictObject({
      expectedVersion: expectedVersionSchema,
      title: titleSchema.optional(),
      description: descriptionSchema.optional(),
      severity: severitySchema.optional(),
    })
    .refine(
      ({ title, description, severity }) =>
        title !== undefined || description !== undefined || severity !== undefined,
      { error: 'Send at least one field to change' },
    ),
};

export const transitionIncidentSchemas = {
  params: idParamsSchema,
  body: z.strictObject({
    expectedVersion: expectedVersionSchema,
    to: z.enum(STATUSES, { error: 'Choose investigating, identified, monitoring or resolved' }),
    message: z
      .string({ error: 'Write a message for the status page' })
      .trim()
      .min(3, { error: 'Use at least 3 characters' })
      .max(2000, { error: 'Use at most 2000 characters' }),
  }),
};

export const addNoteSchemas = {
  params: idParamsSchema,
  body: z.strictObject({
    message: z
      .string({ error: 'Write a note' })
      .trim()
      .min(1, { error: 'Write a note' })
      .max(2000, { error: 'Use at most 2000 characters' }),
  }),
};

export type ListIncidentsQuery = z.output<typeof listIncidentsSchemas.query>;
export type CreateIncidentInput = z.output<typeof createIncidentSchemas.body>;
export type UpdateIncidentInput = z.output<typeof updateIncidentSchemas.body>;
export type TransitionIncidentInput = z.output<typeof transitionIncidentSchemas.body>;
