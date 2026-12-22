import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, type App, type ErrorBody } from './support.ts';

interface AddressBody {
  id: string;
  label: string;
  line1: string;
  city: string;
  pincode: string;
}

interface AddressListBody {
  addresses: AddressBody[];
}

const VALID = { label: 'Home', line1: '12 Park Street', city: 'Kolkata', pincode: '700016' };

function addressFields(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...VALID, ...overrides };
}

function post<T = ErrorBody>(app: App, token: string, fields: Record<string, unknown>) {
  return call<T>(app, 'POST', '/account/addresses', { token, body: fields });
}

async function listFor(app: App, token: string): Promise<AddressBody[]> {
  const res = await call<AddressListBody>(app, 'GET', '/account/addresses', { token });
  return res.body.addresses;
}

async function fill(app: App, token: string, count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    await post(app, token, addressFields({ label: `Place ${i}` }));
  }
}

describe('listing addresses', () => {
  it('answers an empty list before anything is saved', async () => {
    const res = await call<AddressListBody>(createApp(), 'GET', '/account/addresses', { token: 'token-alice' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ addresses: [] });
  });

  it("lists only the caller's addresses, oldest first", async () => {
    const app = createApp();
    await post(app, 'token-alice', addressFields({ label: 'Home' }));
    await post(app, 'token-bob', addressFields({ label: 'Work' }));
    await post(app, 'token-alice', addressFields({ label: 'Office' }));
    const alice = await listFor(app, 'token-alice');
    const bob = await listFor(app, 'token-bob');
    expect(alice.map((address) => address.label)).toEqual(['Home', 'Office']);
    expect(bob.map((address) => address.label)).toEqual(['Work']);
  });

  it('answers 401 unauthenticated without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/account/addresses');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });
});

describe('saving an address', () => {
  it('returns 201 with the saved address including its id', async () => {
    const res = await post<AddressBody>(createApp(), 'token-alice', addressFields());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 'a-1', ...VALID });
  });

  it('numbers ids across all users', async () => {
    const app = createApp();
    const alice = await post<AddressBody>(app, 'token-alice', addressFields());
    const bob = await post<AddressBody>(app, 'token-bob', addressFields());
    expect(alice.body.id).toBe('a-1');
    expect(bob.body.id).toBe('a-2');
  });

  it('saves label, line1 and city after trimming', async () => {
    const res = await post<AddressBody>(
      createApp(),
      'token-alice',
      addressFields({ label: '  Home  ', line1: ' 12 Park Street ', city: ' Kolkata ' }),
    );
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 'a-1', ...VALID });
  });

  it.each([
    ['a 1-character label', { label: 'H' }],
    ['a 20-character label', { label: 'a'.repeat(20) }],
    ['a 100-character line1', { line1: 'a'.repeat(100) }],
    ['a 1-character city', { city: 'K' }],
    ['a 50-character city', { city: 'a'.repeat(50) }],
    ['the lowest pincode', { pincode: '100000' }],
    ['the highest pincode', { pincode: '999999' }],
  ])('accepts %s', async (_label, overrides) => {
    const res = await post(createApp(), 'token-alice', addressFields(overrides));
    expect(res.status).toBe(201);
  });

  it.each([
    ['an empty label', { label: '' }],
    ['a whitespace-only label', { label: '   ' }],
    ['a 21-character label', { label: 'a'.repeat(21) }],
    ['a numeric label', { label: 1 }],
    ['an empty line1', { line1: '' }],
    ['a 101-character line1', { line1: 'a'.repeat(101) }],
    ['a missing line1', { line1: undefined }],
    ['a whitespace-only city', { city: '  ' }],
    ['a 51-character city', { city: 'a'.repeat(51) }],
    ['a 5-digit pincode', { pincode: '70001' }],
    ['a 7-digit pincode', { pincode: '7000160' }],
    ['a pincode starting with 0', { pincode: '012345' }],
    ['a pincode with letters', { pincode: '70001A' }],
    ['a pincode with surrounding spaces', { pincode: ' 700016' }],
    ['a numeric pincode', { pincode: 700016 }],
  ])('answers 422 invalid_input for %s and saves nothing', async (_label, overrides) => {
    const app = createApp();
    const res = await post(app, 'token-alice', addressFields(overrides));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
    expect(await listFor(app, 'token-alice')).toEqual([]);
  });

  it('answers 401 unauthenticated without a token and saves nothing', async () => {
    const app = createApp();
    const res = await call<ErrorBody>(app, 'POST', '/account/addresses', { body: addressFields() });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
    expect(await listFor(app, 'token-alice')).toEqual([]);
  });
});

describe('the five-address limit', () => {
  it('allows five addresses and answers 409 address_limit for a sixth', async () => {
    const app = createApp();
    await fill(app, 'token-alice', 5);
    const res = await post(app, 'token-alice', addressFields());
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('address_limit');
    expect(await listFor(app, 'token-alice')).toHaveLength(5);
  });

  it('checks the body before the limit, so an invalid sixth gives 422', async () => {
    const app = createApp();
    await fill(app, 'token-alice', 5);
    const res = await post(app, 'token-alice', addressFields({ pincode: '12345' }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('does not count another user addresses toward the limit', async () => {
    const app = createApp();
    await fill(app, 'token-alice', 5);
    const res = await post<AddressBody>(app, 'token-bob', addressFields());
    expect(res.status).toBe(201);
  });
});

describe('deleting an address', () => {
  it('returns 204 with no body and removes the address', async () => {
    const app = createApp();
    await post(app, 'token-alice', addressFields());
    const res = await call(app, 'DELETE', '/account/addresses/a-1', { token: 'token-alice' });
    expect(res.status).toBe(204);
    expect(res.body).toBeNull();
    expect(await listFor(app, 'token-alice')).toEqual([]);
  });

  it('answers 404 not_found for an unknown id', async () => {
    const res = await call<ErrorBody>(createApp(), 'DELETE', '/account/addresses/a-99', { token: 'token-alice' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it("answers 404 for another user's address and keeps it", async () => {
    const app = createApp();
    await post(app, 'token-alice', addressFields());
    const res = await call<ErrorBody>(app, 'DELETE', '/account/addresses/a-1', { token: 'token-bob' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
    expect(await listFor(app, 'token-alice')).toHaveLength(1);
  });

  it('never reuses a deleted id', async () => {
    const app = createApp();
    await post(app, 'token-alice', addressFields());
    await call(app, 'DELETE', '/account/addresses/a-1', { token: 'token-alice' });
    const saved = await post<AddressBody>(app, 'token-alice', addressFields());
    expect(saved.body.id).toBe('a-2');
    const again = await call<ErrorBody>(app, 'DELETE', '/account/addresses/a-1', { token: 'token-alice' });
    expect(again.status).toBe(404);
  });

  it('frees a slot toward the limit', async () => {
    const app = createApp();
    await fill(app, 'token-alice', 5);
    await call(app, 'DELETE', '/account/addresses/a-1', { token: 'token-alice' });
    const saved = await post(app, 'token-alice', addressFields());
    expect(saved.status).toBe(201);
    const sixth = await post(app, 'token-alice', addressFields());
    expect(sixth.status).toBe(409);
  });

  it('answers 401 unauthenticated without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'DELETE', '/account/addresses/a-1');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });
});
