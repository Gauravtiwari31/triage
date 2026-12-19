import axios from 'axios';

/** Success envelope for a single resource. */
export interface ApiData<T> {
  data: T;
}

/** Success envelope for one page of a list. */
export interface ApiPage<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
}

/** Every failed request reaches the UI as an ApiError, whatever went wrong underneath. */
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached at all. */
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];
  readonly requestId: string | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    details: ApiErrorDetail[] = [],
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (typeof value !== 'object' || value === null || !('error' in value)) {
    return false;
  }
  const { error } = value;
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string'
  );
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (!axios.isAxiosError(error)) {
    const message = error instanceof Error ? error.message : 'Something went wrong.';
    return new ApiError(0, 'UNKNOWN_ERROR', message);
  }

  const { response } = error;
  if (!response) {
    return new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot reach the server. Check your connection and try again.',
    );
  }

  const headerRequestId: unknown = response.headers['x-request-id'];
  const requestId = typeof headerRequestId === 'string' ? headerRequestId : undefined;

  if (isErrorEnvelope(response.data)) {
    const body = response.data.error;
    return new ApiError(
      response.status,
      body.code,
      body.message,
      body.details ?? [],
      body.requestId ?? requestId,
    );
  }

  return new ApiError(
    response.status,
    'UNEXPECTED_RESPONSE',
    `Unexpected response from the server (HTTP ${response.status}).`,
    [],
    requestId,
  );
}

/** The only axios instance. Components never call it directly; they go through feature hooks. */
export const http = axios.create({
  baseURL: '/api/v1',
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

http.interceptors.response.use(undefined, (error: unknown) => Promise.reject(toApiError(error)));
