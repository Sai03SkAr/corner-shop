import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { addToCart, call, placeOrder, type CartBody, type ErrorBody, type OrderBody } from './support.ts';

const alice = 'token-alice';
const bob = 'token-bob';
const admin = 'token-admin';

describe('orders', () => {
  it('creates an order from the cart and empties the cart', async () => {
    const app = createApp({ now: () => new Date('2026-01-02T03:04:05.000Z') });
    await addToCart(app, alice, 'p-tea', 2);
    await addToCart(app, alice, 'p-pen', 1);
    const res = await call<OrderBody>(app, 'POST', '/orders', { token: alice });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: 'o-1',
      customer: 'alice',
      status: 'placed',
      lines: [
        { productId: 'p-tea', name: 'Assam Tea', quantity: 2, unitPaise: 25000, linePaise: 50000 },
        { productId: 'p-pen', name: 'Gel Pen', quantity: 1, unitPaise: 2000, linePaise: 2000 },
      ],
      subtotalPaise: 52000,
      discountPaise: 0,
      totalPaise: 52000,
      createdAt: '2026-01-02T03:04:05.000Z',
      note: null,
    });
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body.lines).toEqual([]);
    expect(cart.body.coupon).toBeNull();
  });

  it('applies the coupon to the order', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 2);
    await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    const res = await call<OrderBody>(app, 'POST', '/orders', { token: alice });
    expect(res.body).toMatchObject({ subtotalPaise: 50000, discountPaise: 5000, totalPaise: 45000 });
  });

  it('answers 409 empty_cart for an empty cart', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/orders', { token: alice });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('empty_cart');
  });

  it('requires authentication', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/orders');
    expect(res.status).toBe(401);
  });

  it('numbers orders sequentially across customers', async () => {
    const app = createApp();
    const first = await placeOrder(app, alice, 'p-pen', 1);
    const second = await placeOrder(app, bob, 'p-pen', 1);
    const third = await placeOrder(app, alice, 'p-pen', 1);
    expect([first, second, third]).toEqual(['o-1', 'o-2', 'o-3']);
  });

  it('lists only own orders, oldest first', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-pen', 1);
    await placeOrder(app, bob, 'p-pen', 1);
    await placeOrder(app, alice, 'p-book', 1);
    const res = await call<{ orders: OrderBody[] }>(app, 'GET', '/orders', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body.orders.map((o) => o.id)).toEqual(['o-1', 'o-3']);
  });

  it('lists nothing for a customer without orders', async () => {
    const res = await call<{ orders: OrderBody[] }>(createApp(), 'GET', '/orders', { token: alice });
    expect(res.body.orders).toEqual([]);
  });

  it('returns an own order by id', async () => {
    const app = createApp();
    const id = await placeOrder(app, alice, 'p-pen', 1);
    const res = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: alice });
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
  });

  it('hides another customer order behind 404 not_found', async () => {
    const app = createApp();
    const id = await placeOrder(app, alice, 'p-pen', 1);
    const res = await call<ErrorBody>(app, 'GET', `/orders/${id}`, { token: bob });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('answers the same 404 for a missing order', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/orders/o-99', { token: bob });
    expect(res.status).toBe(404);
  });

  it('lets an admin read any order', async () => {
    const app = createApp();
    const id = await placeOrder(app, alice, 'p-pen', 1);
    const res = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: admin });
    expect(res.status).toBe(200);
    expect(res.body.customer).toBe('alice');
  });

  it('answers 500 internal_error without details when something unexpected fails', async () => {
    const app = createApp({
      now: () => {
        throw new Error('secret-internal-detail');
      },
    });
    await addToCart(app, alice, 'p-pen', 1);
    const res = await call<ErrorBody>(app, 'POST', '/orders', { token: alice });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'internal_error', message: 'Internal server error' } });
  });

  it('stores the trimmed note and shows it in every order read', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-pen', 1);
    const created = await call<OrderBody>(app, 'POST', '/orders', { token: alice, body: { note: '  Leave at the gate  ' } });
    expect(created.status).toBe(201);
    expect(created.body.note).toBe('Leave at the gate');
    const byId = await call<OrderBody>(app, 'GET', `/orders/${created.body.id}`, { token: alice });
    expect(byId.body.note).toBe('Leave at the gate');
    const list = await call<{ orders: OrderBody[] }>(app, 'GET', '/orders', { token: alice });
    expect(list.body.orders[0]?.note).toBe('Leave at the gate');
  });

  it.each<[string, unknown]>([
    ['no body', undefined],
    ['an empty object', {}],
    ['a blank note', { note: '   ' }],
  ])('stores a null note for %s', async (_label, body) => {
    const app = createApp();
    await addToCart(app, alice, 'p-pen', 1);
    const res = await call<OrderBody>(app, 'POST', '/orders', { token: alice, body });
    expect(res.status).toBe(201);
    expect(res.body.note).toBeNull();
  });

  it('accepts a note of exactly 200 characters after trimming', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-pen', 1);
    const note = 'n'.repeat(200);
    const res = await call<OrderBody>(app, 'POST', '/orders', { token: alice, body: { note: `  ${note}  ` } });
    expect(res.status).toBe(201);
    expect(res.body.note).toBe(note);
  });

  it('answers 422 invalid_input for a note over 200 characters after trimming, keeping the cart', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-pen', 1);
    const res = await call<ErrorBody>(app, 'POST', '/orders', { token: alice, body: { note: ` ${'n'.repeat(201)} ` } });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body.lines).toHaveLength(1);
    const orders = await call<{ orders: OrderBody[] }>(app, 'GET', '/orders', { token: alice });
    expect(orders.body.orders).toEqual([]);
  });

  it.each<unknown>([5, true, ['tea'], { text: 'x' }, null])('answers 422 invalid_input for a non-string note %j', async (note) => {
    const app = createApp();
    await addToCart(app, alice, 'p-pen', 1);
    const res = await call<ErrorBody>(app, 'POST', '/orders', { token: alice, body: { note } });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
    const orders = await call<{ orders: OrderBody[] }>(app, 'GET', '/orders', { token: alice });
    expect(orders.body.orders).toEqual([]);
  });
});
