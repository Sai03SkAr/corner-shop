import { ApiError } from './errors.ts';

export const MAX_TEXT_LENGTH = 64;

function invalid(field: string, rule: string): ApiError {
  return new ApiError(422, 'invalid_input', `${field} ${rule}`);
}

export function requireText(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_TEXT_LENGTH) {
    throw invalid(field, `must be a string of 1 to ${MAX_TEXT_LENGTH} characters`);
  }
  return value;
}

export function requireInteger(body: Record<string, unknown>, field: string, min: number, max: number): number {
  const value = body[field];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw invalid(field, `must be an integer from ${min} to ${max}`);
  }
  return value;
}
