import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, placeOrder, type ErrorBody, type OrderBody } from './support.ts';

describe('refunds', () => {
  it('refunds an own placed order and restores stock', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-lamp', 2);
    const res = await call<OrderBody>(app, 'POST', `/orders/${id}/refund`, { token: 'token-alice' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('refunded');
    const product = await call<{ stock: number }>(app, 'GET', '/products/p-lamp');
    expect(product.body.stock).toBe(5);
    const order = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: 'token-alice' });
    expect(order.body.status).toBe('refunded');
  });

  it('answers 409 already_refunded on a second refund without restoring stock twice', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-lamp', 2);
    await call(app, 'POST', `/orders/${id}/refund`, { token: 'token-alice' });
    const again = await call<ErrorBody>(app, 'POST', `/orders/${id}/refund`, { token: 'token-alice' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('already_refunded');
    const product = await call<{ stock: number }>(app, 'GET', '/products/p-lamp');
    expect(product.body.stock).toBe(5);
  });

  it('lets an admin refund any order', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<OrderBody>(app, 'POST', `/orders/${id}/refund`, { token: 'token-admin' });
    expect(res.status).toBe(200);
  });

  it('hides another customer order behind 404 and leaves it untouched', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<ErrorBody>(app, 'POST', `/orders/${id}/refund`, { token: 'token-bob' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
    const order = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: 'token-alice' });
    expect(order.body.status).toBe('placed');
  });

  it('answers 404 for an unknown order and 401 without a token', async () => {
    const app = createApp();
    expect((await call(app, 'POST', '/orders/o-9/refund', { token: 'token-alice' })).status).toBe(404);
    expect((await call(app, 'POST', '/orders/o-9/refund')).status).toBe(401);
  });
});
