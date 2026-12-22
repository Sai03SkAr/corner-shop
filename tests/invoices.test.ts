import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, placeOrder, type ErrorBody } from './support.ts';

interface InvoiceBody {
  invoiceNumber: string;
  orderId: string;
  totalPaise: number;
  taxablePaise: number;
  gstPaise: number;
}

describe('invoices', () => {
  it('returns the invoice fields for an own order', async () => {
    const app = createApp({ now: () => new Date('2026-03-01T10:00:00.000Z') });
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<InvoiceBody>(app, 'GET', `/orders/${id}/invoice`, { token: 'token-alice' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      invoiceNumber: 'INV-2026-000001',
      orderId: 'o-1',
      totalPaise: 2000,
      taxablePaise: 1695,
      gstPaise: 305,
    });
  });

  it('splits a GST-inclusive total into taxable and GST parts, rounding to the nearest paise', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-lamp', 1);
    const res = await call<InvoiceBody>(app, 'GET', `/orders/${id}/invoice`, { token: 'token-alice' });
    expect(res.body).toMatchObject({ totalPaise: 129900, taxablePaise: 110085, gstPaise: 19815 });
  });

  it('pads the order number to 6 digits, so order o-7 gives INV-2026-000007', async () => {
    const app = createApp({ now: () => new Date('2026-06-15T12:00:00.000Z') });
    let id = '';
    for (let i = 0; i < 7; i++) {
      id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    }
    expect(id).toBe('o-7');
    const res = await call<InvoiceBody>(app, 'GET', `/orders/${id}/invoice`, { token: 'token-alice' });
    expect(res.body.invoiceNumber).toBe('INV-2026-000007');
  });

  it('takes the year from the order createdAt in UTC', async () => {
    const app = createApp({ now: () => new Date('2025-12-31T23:59:59.000Z') });
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<InvoiceBody>(app, 'GET', `/orders/${id}/invoice`, { token: 'token-alice' });
    expect(res.body.invoiceNumber).toBe('INV-2025-000001');
  });

  it('lets an admin read the invoice of any order', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<InvoiceBody>(app, 'GET', `/orders/${id}/invoice`, { token: 'token-admin' });
    expect(res.status).toBe(200);
    expect(res.body.orderId).toBe(id);
  });

  it('hides another customer order and an unknown order behind 404 not_found', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    const other = await call<ErrorBody>(app, 'GET', `/orders/${id}/invoice`, { token: 'token-bob' });
    expect(other.status).toBe(404);
    expect(other.body.error.code).toBe('not_found');
    const missing = await call<ErrorBody>(app, 'GET', '/orders/o-99/invoice', { token: 'token-alice' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('not_found');
  });

  it('requires authentication', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/orders/o-1/invoice');
    expect(res.status).toBe(401);
  });

  it('answers 409 no_invoice for a refunded order', async () => {
    const app = createApp();
    const id = await placeOrder(app, 'token-alice', 'p-pen', 1);
    await call(app, 'POST', `/orders/${id}/refund`, { token: 'token-alice' });
    const res = await call<ErrorBody>(app, 'GET', `/orders/${id}/invoice`, { token: 'token-alice' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('no_invoice');
  });
});
