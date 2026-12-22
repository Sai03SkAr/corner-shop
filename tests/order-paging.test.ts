import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, placeOrder, type ErrorBody, type OrderBody } from './support.ts';

const alice = 'token-alice';
const bob = 'token-bob';

interface OrdersPage {
  orders: OrderBody[];
  total: number;
}

type App = ReturnType<typeof createApp>;

function getOrders(app: App, token: string, query = '') {
  return call<OrdersPage>(app, 'GET', `/orders${query}`, { token });
}

// Alice owns o-1, o-3 and o-4; Bob owns o-2.
async function seedOrders(): Promise<App> {
  const app = createApp();
  await placeOrder(app, alice, 'p-pen', 1);
  await placeOrder(app, bob, 'p-pen', 1);
  await placeOrder(app, alice, 'p-book', 1);
  await placeOrder(app, alice, 'p-soap', 1);
  return app;
}

function ids(page: OrdersPage): string[] {
  return page.orders.map((order) => order.id);
}

describe('order paging', () => {
  it('returns the caller orders oldest first with their total', async () => {
    const res = await getOrders(await seedOrders(), alice);
    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual(['o-1', 'o-3', 'o-4']);
    expect(res.body.total).toBe(3);
  });

  it('returns only the requested slice for limit and offset', async () => {
    const app = await seedOrders();
    const page = await getOrders(app, alice, '?limit=2&offset=1');
    expect(ids(page.body)).toEqual(['o-3', 'o-4']);
    expect(page.body.total).toBe(3);
    const first = await getOrders(app, alice, '?limit=1');
    expect(ids(first.body)).toEqual(['o-1']);
  });

  it('includes the total of all caller orders with or without paging', async () => {
    const app = await seedOrders();
    const unpaged = await getOrders(app, alice);
    const limited = await getOrders(app, alice, '?limit=1');
    const offset = await getOrders(app, alice, '?offset=1');
    expect([unpaged.body.total, limited.body.total, offset.body.total]).toEqual([3, 3, 3]);
  });

  it('counts only the caller orders in the total', async () => {
    const res = await getOrders(await seedOrders(), bob, '?limit=1');
    expect(ids(res.body)).toEqual(['o-2']);
    expect(res.body.total).toBe(1);
  });

  it.each(['1', '50'])('accepts limit=%s, the bounds of 1 to 50', async (value) => {
    const res = await getOrders(await seedOrders(), alice, `?limit=${value}`);
    expect(res.status).toBe(200);
  });

  it.each(['0', '51', '-1', '1.5', 'abc', ''])('answers 422 invalid_input for limit=%j', async (value) => {
    const res = await call<ErrorBody>(await seedOrders(), 'GET', `/orders?limit=${value}`, { token: alice });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it.each(['-1', '1.5', 'abc', ''])('answers 422 invalid_input for offset=%j', async (value) => {
    const res = await call<ErrorBody>(await seedOrders(), 'GET', `/orders?offset=${value}`, { token: alice });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('returns all remaining orders when limit is left out', async () => {
    const res = await getOrders(await seedOrders(), alice, '?offset=1');
    expect(ids(res.body)).toEqual(['o-3', 'o-4']);
  });

  it('starts at the first order when offset is left out', async () => {
    const res = await getOrders(await seedOrders(), alice, '?limit=2');
    expect(ids(res.body)).toEqual(['o-1', 'o-3']);
  });

  it.each(['?offset=3', '?offset=10&limit=5'])('gives an empty list with the correct total for %s', async (query) => {
    const res = await getOrders(await seedOrders(), alice, query);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ orders: [], total: 3 });
  });

  it('gives an empty list and a total of 0 for a customer without orders', async () => {
    const res = await getOrders(createApp(), alice, '?limit=5&offset=2');
    expect(res.body).toEqual({ orders: [], total: 0 });
  });
});
