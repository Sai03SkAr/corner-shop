import type { Context } from 'hono';
import { ApiError } from './errors.ts';
import type { User } from './state.ts';

export interface AppEnv {
  Variables: { user: User };
}

export const MAX_BODY_CHARS = 10_000;

export async function readJsonObject(c: Context): Promise<Record<string, unknown>> {
  const text = await c.req.text();
  if (text.length > MAX_BODY_CHARS) {
    throw new ApiError(413, 'payload_too_large', 'Request body is too large');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ApiError(400, 'bad_json', 'Request body is not valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ApiError(422, 'invalid_input', 'Request body must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}
