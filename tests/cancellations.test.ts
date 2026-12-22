import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, placeOrder, type App, type ErrorBody, type OrderBody } from './support.ts';

const START = new Date('2026-01-02T03:04:05.000Z');
const MINUTE_MS = 60 * 1000;
const CANCEL_WINDOW_MS = 30 * MINUTE_MS;

function timedApp(): { app: App; travelTo: (offsetMs: number) => void } {
  let now = START;
  return {
    app: createApp({ now: () => now }),
    travelTo: (offsetMs) => {
      now = new Date(START.getTime() + offsetMs);
    },
  };
}

describe('cancellations', () => {
  it('cancels an own placed order and restores stock', async () => {
    const { app } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-lamp', 2);
    const res = await call<OrderBody>(app, 'POST', `/orders/${id}/cancel`, { token: 'token-alice' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    const product = await call<{ stock: number }>(app, 'GET', '/products/p-lamp');
    expect(product.body.stock).toBe(5);
    const order = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: 'token-alice' });
    expect(order.body.status).toBe('cancelled');
  });

  it('allows cancelling exactly 30 minutes after createdAt', async () => {
    const { app, travelTo } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    travelTo(CANCEL_WINDOW_MS);
    const res = await call<OrderBody>(app, 'POST', `/orders/${id}/cancel`, { token: 'token-alice' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
  });

  it('answers 409 cancel_window_closed just after 30 minutes and changes nothing', async () => {
    const { app, travelTo } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-lamp', 2);
    travelTo(CANCEL_WINDOW_MS + 1);
    const res = await call<ErrorBody>(app, 'POST', `/orders/${id}/cancel`, { token: 'token-alice' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('cancel_window_closed');
    const order = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: 'token-alice' });
    expect(order.body.status).toBe('placed');
    const product = await call<{ stock: number }>(app, 'GET', '/products/p-lamp');
    expect(product.body.stock).toBe(3);
  });

  it('answers 409 not_cancellable for a refunded order, whatever its age', async () => {
    const { app, travelTo } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    await call(app, 'POST', `/orders/${id}/refund`, { token: 'token-alice' });
    travelTo(CANCEL_WINDOW_MS * 4);
    const res = await call<ErrorBody>(app, 'POST', `/orders/${id}/cancel`, { token: 'token-alice' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('not_cancellable');
    const order = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: 'token-alice' });
    expect(order.body.status).toBe('refunded');
  });

  it('answers 409 not_cancellable on a second cancel without restoring stock twice', async () => {
    const { app } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-lamp', 2);
    await call(app, 'POST', `/orders/${id}/cancel`, { token: 'token-alice' });
    const again = await call<ErrorBody>(app, 'POST', `/orders/${id}/cancel`, { token: 'token-alice' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('not_cancellable');
    const product = await call<{ stock: number }>(app, 'GET', '/products/p-lamp');
    expect(product.body.stock).toBe(5);
  });

  it('lets an admin cancel any order', async () => {
    const { app } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<OrderBody>(app, 'POST', `/orders/${id}/cancel`, { token: 'token-admin' });
    expect(res.status).toBe(200);
    expect(res.body.customer).toBe('alice');
  });

  it('hides another customer order behind 404 and leaves it placed', async () => {
    const { app } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<ErrorBody>(app, 'POST', `/orders/${id}/cancel`, { token: 'token-bob' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
    const order = await call<OrderBody>(app, 'GET', `/orders/${id}`, { token: 'token-alice' });
    expect(order.body.status).toBe('placed');
  });

  it('answers 404 for an unknown order and 401 without a token', async () => {
    const { app } = timedApp();
    expect((await call(app, 'POST', '/orders/o-9/cancel', { token: 'token-alice' })).status).toBe(404);
    expect((await call(app, 'POST', '/orders/o-9/cancel')).status).toBe(401);
  });

  it('refuses to refund a cancelled order with 409 not_cancellable and leaves stock alone', async () => {
    const { app } = timedApp();
    const id = await placeOrder(app, 'token-alice', 'p-lamp', 2);
    await call(app, 'POST', `/orders/${id}/cancel`, { token: 'token-alice' });
    const res = await call<ErrorBody>(app, 'POST', `/orders/${id}/refund`, { token: 'token-alice' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('not_cancellable');
    const product = await call<{ stock: number }>(app, 'GET', '/products/p-lamp');
    expect(product.body.stock).toBe(5);
  });
});
