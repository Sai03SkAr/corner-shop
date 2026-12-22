import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { addToCart, call, placeOrder, type CartBody, type ErrorBody } from './support.ts';

const alice = 'token-alice';
const bob = 'token-bob';
const admin = 'token-admin';

interface ReorderBody {
  added: string[];
  skipped: string[];
  cart: CartBody;
}

describe('reorder', () => {
  it('adds the lines of a past order to the cart with their quantities', async () => {
    const app = createApp();
    const id = await placeOrder(app, alice, 'p-tea', 2);
    const res = await call<ReorderBody>(app, 'POST', `/orders/${id}/reorder`, { token: alice });
    expect(res.status).toBe(200);
    expect(res.body.added).toEqual(['p-tea']);
    expect(res.body.skipped).toEqual([]);
    expect(res.body.cart.lines).toEqual([
      { productId: 'p-tea', name: 'Assam Tea', quantity: 2, unitPaise: 25000, linePaise: 50000 },
    ]);
  });

  it('adds quantities to lines already in the cart', async () => {
    const app = createApp();
    const id = await placeOrder(app, alice, 'p-pen', 3);
    await addToCart(app, alice, 'p-pen', 4);
    const res = await call<ReorderBody>(app, 'POST', `/orders/${id}/reorder`, { token: alice });
    expect(res.body.cart.lines).toHaveLength(1);
    expect(res.body.cart.lines[0]?.quantity).toBe(7);
  });

  
  it('skips a line once stock is gone and still adds the other lines', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-pen', 1);
    await addToCart(app, alice, 'p-lamp', 2);
    const created = await call<{ id: string }>(app, 'POST', '/orders', { token: alice });
    await placeOrder(app, bob, 'p-lamp', 3);
    const res = await call<ReorderBody>(app, 'POST', `/orders/${created.body.id}/reorder`, { token: alice });
    expect(res.body.added).toEqual(['p-pen']);
    expect(res.body.skipped).toEqual(['p-lamp']);
  });

  
  
  it('uses the current price rather than the price the order was placed at', async () => {
    const app = createApp();
    const id = await placeOrder(app, alice, 'p-pen', 1);
    await call(app, 'PATCH', '/admin/products/p-pen/price', { token: admin, body: { pricePaise: 3000 } });
    const res = await call<ReorderBody>(app, 'POST', `/orders/${id}/reorder`, { token: alice });
    expect(res.body.cart.lines[0]).toEqual({
      productId: 'p-pen',
      name: 'Gel Pen',
      quantity: 1,
      unitPaise: 3000,
      linePaise: 3000,
    });
  });

  it.each<[string, string]>([
    ['another customer', bob],
    ['an admin', admin],
  ])('answers 404 not_found and changes nothing when %s reorders the order', async (_label, token) => {
    const app = createApp();
    const id = await placeOrder(app, alice, 'p-pen', 1);
    const res = await call<ErrorBody>(app, 'POST', `/orders/${id}/reorder`, { token });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
    const cart = await call<CartBody>(app, 'GET', '/cart', { token });
    expect(cart.body.lines).toEqual([]);
  });

  it('answers 404 not_found for an unknown order', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/orders/o-99/reorder', { token: alice });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('requires authentication', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/orders/o-1/reorder');
    expect(res.status).toBe(401);
  });
});
