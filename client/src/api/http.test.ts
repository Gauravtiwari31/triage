import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { ApiError, toApiError } from './http';

function axiosErrorWith(status: number, data: unknown, headers: Record<string, string> = {}) {
  const config = { headers: new AxiosHeaders() };
  const response: AxiosResponse = {
    status,
    statusText: '',
    data,
    headers: new AxiosHeaders(headers),
    config,
  };
  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, {}, response);
}

describe('toApiError', () => {
  it('maps the server error envelope onto ApiError', () => {
    const error = toApiError(
      axiosErrorWith(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: [{ path: 'title', message: 'Too short' }],
          requestId: 'req-1',
        },
      }),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Invalid input',
      details: [{ path: 'title', message: 'Too short' }],
      requestId: 'req-1',
    });
  });

  it('falls back to the X-Request-Id header for non-envelope responses', () => {
    const error = toApiError(
      axiosErrorWith(502, '<html>Bad gateway</html>', { 'x-request-id': 'req-2' }),
    );

    expect(error).toMatchObject({ status: 502, code: 'UNEXPECTED_RESPONSE', requestId: 'req-2' });
  });

  it('reports a network error when there is no response', () => {
    const error = toApiError(new AxiosError('Network Error', 'ERR_NETWORK'));

    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
