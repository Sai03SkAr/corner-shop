import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, placeOrder, type ErrorBody } from './support.ts';

interface SalesBody {
  orders: number;
  revenuePaise: number;
}

describe('sales report', () => {
  it('is zero for a fresh shop', async () => {
    const res = await call<SalesBody>(createApp(), 'GET', '/admin/reports/sales', { token: 'token-admin' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ orders: 0, revenuePaise: 0 });
  });

  it('counts non-refunded orders only', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    const refunded = await placeOrder(app, 'token-bob', 'p-lamp', 1);
    await placeOrder(app, 'token-bob', 'p-pen', 2);
    await call(app, 'POST', `/orders/${refunded}/refund`, { token: 'token-bob' });
    const res = await call<SalesBody>(app, 'GET', '/admin/reports/sales', { token: 'token-admin' });
    expect(res.body).toEqual({ orders: 2, revenuePaise: 29000 });
  });

  it('leaves cancelled orders out of the count and revenue', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    const cancelled = await placeOrder(app, 'token-bob', 'p-lamp', 1);
    await call(app, 'POST', `/orders/${cancelled}/cancel`, { token: 'token-bob' });
    const res = await call<SalesBody>(app, 'GET', '/admin/reports/sales', { token: 'token-admin' });
    expect(res.body).toEqual({ orders: 1, revenuePaise: 25000 });
  });

  it('answers 403 forbidden to customers', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/sales', { token: 'token-alice' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('answers 401 without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/sales');
    expect(res.status).toBe(401);
  });
});
