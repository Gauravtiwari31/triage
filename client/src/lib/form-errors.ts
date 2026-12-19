import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '../api/http';

/**
 * Puts the server's field errors (`error.details`) onto the matching form fields and focuses
 * the first one. A list item's error (`services.1`) goes onto its list (`services`). Returns
 * false when nothing matched, so the caller shows a form-level message.
 */
export function applyServerFieldErrors<T extends FieldValues>(
  error: unknown,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
): boolean {
  if (!(error instanceof ApiError)) {
    return false;
  }
  let matched = false;
  for (const detail of error.details) {
    const field = fields.find((name) => detail.path === name || detail.path.startsWith(`${name}.`));
    if (field) {
      setError(field, { type: 'server', message: detail.message }, { shouldFocus: !matched });
      matched = true;
    }
  }
  return matched;
}
