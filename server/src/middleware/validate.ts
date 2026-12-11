import type { RequestHandler, Response } from 'express';
import type { z, ZodType } from 'zod';
import { BadRequestError } from '../lib/errors.js';

export interface RequestSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

export type ValidatedInput<S extends RequestSchemas> = {
  [K in keyof S]: S[K] extends ZodType ? z.output<S[K]> : never;
};

/**
 * Parses params, query and body with the route's Zod schemas and stores the parsed values on
 * res.locals.input. (Express 5 made req.query a read-only getter, so it can't be replaced.)
 *
 * - Bad path params are always bad ids here, so they become 400 INVALID_ID.
 * - Bad query/body values throw a ZodError, which the error handler turns into
 *   400 VALIDATION_ERROR with one detail per field.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, res, next) => {
    const input: Record<string, unknown> = {};

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        throw new BadRequestError('The id in the URL is not valid.', {
          code: 'INVALID_ID',
          details: result.error.issues.map((issue) => ({
            path: issue.path.map(String).join('.'),
            message: issue.message,
          })),
        });
      }
      input.params = result.data;
    }
    if (schemas.query) {
      input.query = schemas.query.parse(req.query);
    }
    if (schemas.body) {
      // Express 5 leaves req.body undefined when no body was parsed.
      input.body = schemas.body.parse(req.body ?? {});
    }

    res.locals.input = input;
    next();
  };
}

/** Typed read of what validate() stored. Pass the same schemas object the route used. */
export function inputOf<S extends RequestSchemas>(res: Response, _schemas: S): ValidatedInput<S> {
  return res.locals.input as ValidatedInput<S>;
}
