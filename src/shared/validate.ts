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

export function requireTrimmedText(body: Record<string, unknown>, field: string, min: number, max: number): string {
  const value = body[field];
  const trimmed = typeof value === 'string' ? value.trim() : undefined;
  if (trimmed === undefined || trimmed.length < min || trimmed.length > max) {
    throw invalid(field, `must be a string of ${min} to ${max} characters after trimming`);
  }
  return trimmed;
}

// Absent means null. Present must be a string; after trimming, blank means null and longer than max is invalid.
export function optionalTrimmedText(body: Record<string, unknown>, field: string, max: number): string | null {
  const value = body[field];
  if (value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    throw invalid(field, `must be a string of up to ${max} characters after trimming`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw invalid(field, `must be a string of up to ${max} characters after trimming`);
  }
  return trimmed === '' ? null : trimmed;
}

const PINCODE_PATTERN = /^[1-9]\d{5}$/;

export function requirePincode(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || !PINCODE_PATTERN.test(value)) {
    throw invalid(field, 'must be a string of 6 digits that does not start with 0');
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
