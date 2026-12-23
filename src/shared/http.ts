import type { Context } from 'hono';
import { ApiError } from './errors.ts';
import type { User } from './state.ts';

export interface AppEnv {
  Variables: { user: User };
}

export const MAX_BODY_CHARS = 10_000;

export async function readJsonObject(c: Context): Promise<Record<string, unknown>> {
  return parseJsonObject(await c.req.text());
}

// A missing or blank body reads as an empty object, so every field in it is optional.
export async function readOptionalJsonObject(c: Context): Promise<Record<string, unknown>> {
  const text = await c.req.text();
  return text.length <= MAX_BODY_CHARS && text.trim() === '' ? {} : parseJsonObject(text);
}

// For routes that ignore the body: the size limit still applies.
export async function refuseOversizedBody(c: Context): Promise<void> {
  assertBodySize(await c.req.text());
}

function assertBodySize(text: string): void {
  if (text.length > MAX_BODY_CHARS) {
    throw new ApiError(413, 'payload_too_large', 'Request body is too large');
  }
}

function parseJsonObject(text: string): Record<string, unknown> {
  assertBodySize(text);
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
