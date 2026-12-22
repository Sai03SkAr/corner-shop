import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, type App, type ErrorBody } from './support.ts';

const admin = 'token-admin';
const alice = 'token-alice';

interface ProductBody {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
  stock: number;
}

function restock(app: App, token: string, id: string, quantity: unknown) {
  return call<ProductBody | ErrorBody>(app, 'POST', `/admin/products/${id}/restock`, { token, body: { quantity } });
}

async function stockOf(app: App, id: string): Promise<number> {
  const res = await call<ProductBody>(app, 'GET', `/products/${id}`);
  return res.body.stock;
}

describe('admin restock', () => {
  it('adds the quantity to the stock and answers 200 with the product', async () => {
    const app = createApp();
    const res = await restock(app, admin, 'p-lamp', 3);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'p-lamp', name: 'Desk Lamp', category: 'home', pricePaise: 129900, stock: 8 });
    expect(await stockOf(app, 'p-lamp')).toBe(8);
  });

  it('accepts the quantity bounds 1 and 1000', async () => {
    const app = createApp();
    const low = await restock(app, admin, 'p-pen', 1);
    expect(low.status).toBe(200);
    const high = await restock(app, admin, 'p-pen', 1000);
    expect(high.status).toBe(200);
    expect(high.body).toMatchObject({ stock: 1201 });
  });

  it('answers 422 invalid_input for a quantity outside 1 to 1000 and keeps the stock', async () => {
    const app = createApp();
    for (const quantity of [0, -5, 1001]) {
      const res = await restock(app, admin, 'p-lamp', quantity);
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ error: { code: 'invalid_input' } });
    }
    expect(await stockOf(app, 'p-lamp')).toBe(5);
  });

  it('answers 422 invalid_input for a quantity that is not an integer and keeps the stock', async () => {
    const app = createApp();
    for (const quantity of [1.5, '2', null, true]) {
      const res = await restock(app, admin, 'p-lamp', quantity);
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ error: { code: 'invalid_input' } });
    }
    expect(await stockOf(app, 'p-lamp')).toBe(5);
  });

  it('answers 422 invalid_input when quantity is missing or the body is not an object', async () => {
    const app = createApp();
    const missing = await call<ErrorBody>(app, 'POST', '/admin/products/p-lamp/restock', {
      token: admin,
      body: { amount: 2 },
    });
    expect(missing.status).toBe(422);
    const array = await call<ErrorBody>(app, 'POST', '/admin/products/p-lamp/restock', {
      token: admin,
      body: [2],
    });
    expect(array.status).toBe(422);
    expect(array.body.error.code).toBe('invalid_input');
    expect(await stockOf(app, 'p-lamp')).toBe(5);
  });

  it('allows stock of exactly 10000 and answers 409 stock_limit beyond it, changing nothing', async () => {
    const app = createApp();
    for (let i = 0; i < 9; i++) {
      await restock(app, admin, 'p-pen', 1000);
    }
    const exact = await restock(app, admin, 'p-pen', 800);
    expect(exact.status).toBe(200);
    expect(exact.body).toMatchObject({ stock: 10000 });
    const over = await restock(app, admin, 'p-pen', 1);
    expect(over.status).toBe(409);
    expect(over.body).toMatchObject({ error: { code: 'stock_limit' } });
    expect(await stockOf(app, 'p-pen')).toBe(10000);
  });

  it('answers 404 not_found for an unknown product', async () => {
    const app = createApp();
    const res = await restock(app, admin, 'p-nope', 2);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: { code: 'not_found' } });
  });

  it('checks the body before the product, so an invalid body on an unknown product gives 422', async () => {
    const res = await restock(createApp(), admin, 'p-nope', 0);
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: { code: 'invalid_input' } });
  });

  it('answers 403 forbidden to customers and changes nothing', async () => {
    const app = createApp();
    const res = await restock(app, alice, 'p-pen', 5);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: { code: 'forbidden' } });
    expect(await stockOf(app, 'p-pen')).toBe(200);
  });
});
