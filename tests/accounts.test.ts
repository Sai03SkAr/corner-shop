import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, type ErrorBody } from './support.ts';

interface AccountBody {
  id: string;
  role: string;
  name: string;
  email: string;
}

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

describe('changing the display name', () => {
  it('changes the caller name and returns the account', async () => {
    const res = await call<AccountBody>(createApp(), 'PATCH', '/account', {
      token: 'token-alice',
      body: { name: 'Alicia' },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'alice', role: 'customer', name: 'Alicia', email: 'alice@example.com' });
  });

  it('trims surrounding whitespace before checking the length and saving', async () => {
    const res = await call<AccountBody>(createApp(), 'PATCH', '/account', {
      token: 'token-alice',
      body: { name: `  ${'a'.repeat(60)}  ` },
    });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('a'.repeat(60));
  });

  it.each([
    ['a single character', 'A'],
    ['exactly 60 characters', 'a'.repeat(60)],
  ])('accepts a name of %s', async (_label, name) => {
    const res = await call<AccountBody>(createApp(), 'PATCH', '/account', { token: 'token-alice', body: { name } });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe(name);
  });

  it.each([
    ['an empty', ''],
    ['a whitespace-only', '   '],
    ['a 61-character', 'a'.repeat(61)],
    ['a numeric', 42],
    ['a missing', undefined],
  ])('answers 422 invalid_input and keeps the name for %s name', async (_label, name) => {
    const app = createApp();
    const res = await call<ErrorBody>(app, 'PATCH', '/account', { token: 'token-alice', body: { name } });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
    const account = await call<AccountBody>(app, 'GET', '/account', { token: 'token-alice' });
    expect(account.body.name).toBe('Alice');
  });

  it('ignores id, role and email in the body', async () => {
    const res = await call<AccountBody>(createApp(), 'PATCH', '/account', {
      token: 'token-alice',
      body: { name: 'Alicia', id: 'bob', role: 'admin', email: 'mallory@example.com' },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'alice', role: 'customer', name: 'Alicia', email: 'alice@example.com' });
  });

  it('shows the new name on GET and leaves other users unaffected', async () => {
    const app = createApp();
    await call(app, 'PATCH', '/account', { token: 'token-alice', body: { name: 'Alicia' } });
    const alice = await call<AccountBody>(app, 'GET', '/account', { token: 'token-alice' });
    const bob = await call<AccountBody>(app, 'GET', '/account', { token: 'token-bob' });
    expect(alice.body.name).toBe('Alicia');
    expect(bob.body.name).toBe('Bob');
  });

  it('answers 401 unauthenticated without a token and changes nothing', async () => {
    const app = createApp();
    const res = await call<ErrorBody>(app, 'PATCH', '/account', { body: { name: 'Mallory' } });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
    const alice = await call<AccountBody>(app, 'GET', '/account', { token: 'token-alice' });
    expect(alice.body.name).toBe('Alice');
  });
});
