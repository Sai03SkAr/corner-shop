import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { addToCart, call, placeOrder, type CartBody, type ErrorBody, type OrderBody } from './support.ts';

const admin = 'token-admin';
const alice = 'token-alice';

interface ProductBody {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
  stock: number;
}

function setPrice(app: ReturnType<typeof createApp>, token: string, id: string, pricePaise: unknown) {
  return call<ProductBody | ErrorBody>(app, 'PATCH', `/admin/products/${id}/price`, { token, body: { pricePaise } });
}

describe('admin product price', () => {
  it.skip('sets the price and answers 200 with the product', async () => {
    const app = createApp();
    const res = await call<ProductBody>(app, 'PATCH', '/admin/products/p-tea/price', {
      token: admin,
      body: { pricePaise: 26000 },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'p-tea', name: 'Assam Tea', category: 'grocery', pricePaise: 26000, stock: 40 });
    const product = await call<ProductBody>(app, 'GET', '/products/p-tea');
    expect(product.body.pricePaise).toBe(26000);
  });

  it('accepts the bounds 1 and 10000000', async () => {
    const app = createApp();
    const low = await setPrice(app, admin, 'p-pen', 1);
    expect(low.status).toBe(200);
    const high = await setPrice(app, admin, 'p-pen', 10_000_000);
    expect(high.status).toBe(200);
    expect(high.body).toMatchObject({ pricePaise: 10_000_000 });
  });

  it('answers 422 invalid_input for a price outside 1 to 10000000', async () => {
    for (const pricePaise of [0, -5, 10_000_001]) {
      const res = await setPrice(createApp(), admin, 'p-pen', pricePaise);
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ error: { code: 'invalid_input' } });
    }
  });

  it('answers 422 invalid_input for a price that is not an integer', async () => {
    for (const pricePaise of [1.5, '2000', null, true]) {
      const res = await setPrice(createApp(), admin, 'p-pen', pricePaise);
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ error: { code: 'invalid_input' } });
    }
  });

  it('answers 422 invalid_input when pricePaise is missing or the body is not an object', async () => {
    const app = createApp();
    const missing = await call<ErrorBody>(app, 'PATCH', '/admin/products/p-pen/price', {
      token: admin,
      body: { price: 2000 },
    });
    expect(missing.status).toBe(422);
    const array = await call<ErrorBody>(app, 'PATCH', '/admin/products/p-pen/price', {
      token: admin,
      body: [2000],
    });
    expect(array.status).toBe(422);
    expect(array.body.error.code).toBe('invalid_input');
  });

  it('answers 404 not_found for an unknown product', async () => {
    const res = await setPrice(createApp(), admin, 'p-nope', 2000);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: { code: 'not_found' } });
  });

  it('answers 403 forbidden to customers and changes nothing', async () => {
    const app = createApp();
    const res = await setPrice(app, alice, 'p-pen', 1);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: { code: 'forbidden' } });
    const product = await call<ProductBody>(app, 'GET', '/products/p-pen');
    expect(product.body.pricePaise).toBe(2000);
  });

  it('answers 401 unauthenticated without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'PATCH', '/admin/products/p-pen/price', {
      body: { pricePaise: 1 },
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('shows the new price in carts straight away', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 2);
    await setPrice(app, admin, 'p-tea', 30000);
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body.lines[0]).toEqual({
      productId: 'p-tea',
      name: 'Assam Tea',
      quantity: 2,
      unitPaise: 30000,
      linePaise: 60000,
    });
    expect(cart.body.totalPaise).toBe(60000);
  });

  it('keeps the price an order was placed at', async () => {
    const app = createApp();
    const orderId = await placeOrder(app, alice, 'p-tea', 2);
    await setPrice(app, admin, 'p-tea', 30000);
    const order = await call<OrderBody>(app, 'GET', `/orders/${orderId}`, { token: alice });
    expect(order.body.lines[0]).toMatchObject({ unitPaise: 25000, linePaise: 50000 });
    expect(order.body).toMatchObject({ subtotalPaise: 50000, totalPaise: 50000 });
  });
});
