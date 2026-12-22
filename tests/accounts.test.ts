import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, type ErrorBody } from './support.ts';

describe('accounts and authentication', () => {
  it.each([
    ['token-alice', { id: 'alice', role: 'customer', name: 'Alice', email: 'alice@example.com' }],
    ['token-bob', { id: 'bob', role: 'customer', name: 'Bob', email: 'bob@example.com' }],
    ['token-admin', { id: 'admin', role: 'admin', name: 'Admin', email: 'admin@example.com' }],
  ])('returns the account for %s', async (token, expected) => {
    const res = await call(createApp(), 'GET', '/account', { token });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expected);
  });

  it('answers 401 unauthenticated without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/account');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('answers 401 for an unknown token', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/account', { token: 'token-mallory' });
    expect(res.status).toBe(401);
  });

  it('answers 401 for a non-bearer scheme', async () => {
    const res = await createApp().request('/account', { headers: { Authorization: 'Basic token-alice' } });
    expect(res.status).toBe(401);
  });

  it('answers 401 for a bearer header with no token', async () => {
    const res = await createApp().request('/account', { headers: { Authorization: 'Bearer' } });
    expect(res.status).toBe(401);
  });

  it('never echoes the token back in an error', async () => {
    const res = await createApp().request('/account', { headers: { Authorization: 'Bearer secret-guess' } });
    expect(await res.text()).not.toContain('secret-guess');
  });
});
