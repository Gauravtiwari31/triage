import { z } from 'zod';

/** A MongoDB ObjectId as it appears in URLs and JSON: 24 hex characters. */
export const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, { error: 'Must be a valid id (24 hexadecimal characters)' });

/** Route params for `/:id` routes. */
export const idParamsSchema = z.strictObject({ id: objectIdSchema });
