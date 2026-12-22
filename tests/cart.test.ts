import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, type CartBody, type ErrorBody } from './support.ts';

const alice = 'token-alice';

describe('cart', () => {
  it('starts empty', async () => {
    const res = await call<CartBody>(createApp(), 'GET', '/cart', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ lines: [], subtotalPaise: 0, discountPaise: 0, totalPaise: 0, coupon: null });
  });

  it('requires authentication', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/cart');
    expect(res.status).toBe(401);
  });

  it('adds an item and prices it from the server', async () => {
    const app = createApp();
    const res = await call<CartBody>(app, 'POST', '/cart/items', {
      token: alice,
      body: { productId: 'p-tea', quantity: 2, pricePaise: 1 },
    });
    expect(res.status).toBe(200);
    expect(res.body.lines).toEqual([
      { productId: 'p-tea', name: 'Assam Tea', quantity: 2, unitPaise: 25000, linePaise: 50000 },
    ]);
    expect(res.body.totalPaise).toBe(50000);
  });

  it('adds to an existing line', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 3 } });
    const res = await call<CartBody>(app, 'POST', '/cart/items', {
      token: alice,
      body: { productId: 'p-pen', quantity: 4 },
    });
    expect(res.body.lines).toHaveLength(1);
    expect(res.body.lines[0]?.quantity).toBe(7);
  });

  it('keeps carts separate per customer', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 1 } });
    const res = await call<CartBody>(app, 'GET', '/cart', { token: 'token-bob' });
    expect(res.body.lines).toEqual([]);
  });

  it('answers 409 out_of_stock when the line would exceed stock', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-lamp', quantity: 4 } });
    const res = await call<ErrorBody>(app, 'POST', '/cart/items', {
      token: alice,
      body: { productId: 'p-lamp', quantity: 2 },
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('out_of_stock');
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body.lines[0]?.quantity).toBe(4);
  });

  it('allows exactly the available stock', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-lamp', quantity: 5 } });
    const res = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(res.body.lines[0]?.quantity).toBe(5);
  });

  it('answers 404 product_not_found for an unknown product', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/items', {
      token: alice,
      body: { productId: 'p-nope', quantity: 1 },
    });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('product_not_found');
  });

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['above the maximum', 51],
    ['fractional', 1.5],
    ['a string', '2'],
    ['null', null],
    ['huge', 1e21],
  ])('answers 422 invalid_input for quantity %s', async (_label, quantity) => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/items', {
      token: alice,
      body: { productId: 'p-pen', quantity },
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it.each([
    ['missing', undefined],
    ['a number', 5],
    ['empty', ''],
    ['too long', 'x'.repeat(65)],
  ])('answers 422 invalid_input for a productId that is %s', async (_label, productId) => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/items', {
      token: alice,
      body: { productId, quantity: 1 },
    });
    expect(res.status).toBe(422);
  });

  it('accepts the quantity bounds 1 and 50', async () => {
    const app = createApp();
    const one = await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 1 } });
    const fifty = await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-soap', quantity: 50 } });
    expect(one.status).toBe(200);
    expect(fifty.status).toBe(200);
  });

  it('answers 400 bad_json for malformed JSON', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/items', { token: alice, rawBody: '{nope' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('bad_json');
  });

  it.each(['[]', '5', 'null', '"text"'])('answers 422 for a non-object body %s', async (rawBody) => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/items', { token: alice, rawBody });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('answers 413 for a huge body instead of crashing', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/items', {
      token: alice,
      rawBody: JSON.stringify({ productId: 'p-pen', quantity: 1, pad: 'x'.repeat(20_000) }),
    });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('payload_too_large');
  });

  it('removes an item', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 1 } });
    const res = await call<CartBody>(app, 'DELETE', '/cart/items/p-pen', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body.lines).toEqual([]);
  });

  it('answers 404 not_found when removing an item that is not in the cart', async () => {
    const res = await call<ErrorBody>(createApp(), 'DELETE', '/cart/items/p-pen', { token: alice });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('empties the cart and the coupon in one call', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-tea', quantity: 2 } });
    await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    const res = await call<CartBody>(app, 'DELETE', '/cart', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ lines: [], subtotalPaise: 0, discountPaise: 0, totalPaise: 0, coupon: null });
  });

  it('answers 200 with the empty cart when the cart is already empty', async () => {
    const res = await call<CartBody>(createApp(), 'DELETE', '/cart', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ lines: [], subtotalPaise: 0, discountPaise: 0, totalPaise: 0, coupon: null });
  });

  it('clears only the caller cart', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 1 } });
    await call(app, 'POST', '/cart/items', { token: 'token-bob', body: { productId: 'p-pen', quantity: 2 } });
    await call(app, 'DELETE', '/cart', { token: alice });
    const bob = await call<CartBody>(app, 'GET', '/cart', { token: 'token-bob' });
    expect(bob.body.lines).toHaveLength(1);
    expect(bob.body.lines[0]?.quantity).toBe(2);
  });

  it('never changes product stock', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-lamp', quantity: 5 } });
    await call(app, 'DELETE', '/cart', { token: alice });
    const res = await call<{ stock: number }>(app, 'GET', '/products/p-lamp');
    expect(res.body.stock).toBe(5);
  });

  it('still removes a single item with DELETE /cart/items/:productId', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 1 } });
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-tea', quantity: 2 } });
    const res = await call<CartBody>(app, 'DELETE', '/cart/items/p-pen', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body.lines.map((line) => line.productId)).toEqual(['p-tea']);
  });

  it('sets a line to exactly the patched quantity', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 3 } });
    const res = await call<CartBody>(app, 'PATCH', '/cart/items/p-pen', { token: alice, body: { quantity: 7 } });
    expect(res.status).toBe(200);
    expect(res.body.lines).toHaveLength(1);
    expect(res.body.lines[0]?.quantity).toBe(7);
  });

  it('removes the line when the patched quantity is 0', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 3 } });
    const res = await call<CartBody>(app, 'PATCH', '/cart/items/p-pen', { token: alice, body: { quantity: 0 } });
    expect(res.status).toBe(200);
    expect(res.body.lines).toEqual([]);
  });

  it.each([
    ['negative', -1],
    ['above the maximum', 51],
    ['fractional', 1.5],
    ['a string', '2'],
    ['null', null],
  ])('answers 422 invalid_input for a patched quantity that is %s', async (_label, quantity) => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-pen', quantity: 3 } });
    const res = await call<ErrorBody>(app, 'PATCH', '/cart/items/p-pen', { token: alice, body: { quantity } });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body.lines[0]?.quantity).toBe(3);
  });

  it('answers 404 not_found when patching a product that is not in the cart', async () => {
    const res = await call<ErrorBody>(createApp(), 'PATCH', '/cart/items/p-pen', {
      token: alice,
      body: { quantity: 2 },
    });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('answers 409 out_of_stock and keeps the cart when the patched quantity exceeds stock', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-lamp', quantity: 2 } });
    const res = await call<ErrorBody>(app, 'PATCH', '/cart/items/p-lamp', { token: alice, body: { quantity: 6 } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('out_of_stock');
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body.lines[0]?.quantity).toBe(2);
  });

  it('allows a patched quantity equal to the stock', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', { token: alice, body: { productId: 'p-lamp', quantity: 2 } });
    const res = await call<CartBody>(app, 'PATCH', '/cart/items/p-lamp', { token: alice, body: { quantity: 5 } });
    expect(res.status).toBe(200);
    expect(res.body.lines[0]?.quantity).toBe(5);
  });
});
