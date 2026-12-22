import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;

  constructor(status: ContentfulStatusCode, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function notFoundError(message = 'Resource not found'): ApiError {
  return new ApiError(404, 'not_found', message);
}

export function errorBody(code: string, message: string): { error: { code: string; message: string } } {
  return { error: { code, message } };
}

// Unexpected errors deliberately lose their message and stack: clients must never see internals.
export function handleError(err: Error, c: Context): Response {
  if (err instanceof ApiError) {
    return c.json(errorBody(err.code, err.message), err.status);
  }
  return c.json(errorBody('internal_error', 'Internal server error'), 500);
}

export function handleNotFound(c: Context): Response {
  return c.json(errorBody('not_found', 'Route not found'), 404);
}
