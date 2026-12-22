import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { addToCart, call, placeOrder } from './support.ts';

interface StockBody {
  stock: number;
}

describe('stock', () => {
  it('is reduced by an order', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-lamp', 2);
    const res = await call<StockBody>(app, 'GET', '/products/p-lamp');
    expect(res.body.stock).toBe(3);
  });

  it('is not reduced by adding to a cart', async () => {
    const app = createApp();
    await addToCart(app, 'token-alice', 'p-lamp', 2);
    const res = await call<StockBody>(app, 'GET', '/products/p-lamp');
    expect(res.body.stock).toBe(5);
  });

  it('stops a second customer from ordering stock the first one took', async () => {
    const app = createApp();
    await addToCart(app, 'token-alice', 'p-lamp', 4);
    await addToCart(app, 'token-bob', 'p-lamp', 4);
    const first = await call(app, 'POST', '/orders', { token: 'token-alice' });
    const second = await call(app, 'POST', '/orders', { token: 'token-bob' });
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ error: { code: 'out_of_stock' } });
    const stock = await call<StockBody>(app, 'GET', '/products/p-lamp');
    expect(stock.body.stock).toBe(1);
  });

  it('keeps the failed customer cart intact', async () => {
    const app = createApp();
    await addToCart(app, 'token-alice', 'p-lamp', 4);
    await addToCart(app, 'token-bob', 'p-lamp', 4);
    await call(app, 'POST', '/orders', { token: 'token-alice' });
    await call(app, 'POST', '/orders', { token: 'token-bob' });
    const cart = await call<{ lines: unknown[] }>(app, 'GET', '/cart', { token: 'token-bob' });
    expect(cart.body.lines).toHaveLength(1);
  });
});
