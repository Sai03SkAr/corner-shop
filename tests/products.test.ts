import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, type ErrorBody } from './support.ts';

interface ProductBody {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
  stock: number;
}

describe('products', () => {
  it('lists the six seeded products without authentication', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-tea', 'p-rice', 'p-soap', 'p-lamp', 'p-book', 'p-pen']);
    expect(res.body.products[0]).toEqual({
      id: 'p-tea',
      name: 'Assam Tea',
      category: 'grocery',
      pricePaise: 25000,
      stock: 40,
    });
  });

  it('returns one product by id', async () => {
    const res = await call<ProductBody>(createApp(), 'GET', '/products/p-lamp');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'p-lamp', name: 'Desk Lamp', category: 'home', pricePaise: 129900, stock: 5 });
  });

  it('answers 404 not_found for an unknown product', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/products/p-nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('treats hostile ids as plain unknown ids', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', `/products/${encodeURIComponent("' OR 1=1 --")}`);
    expect(res.status).toBe(404);
  });

  it('gives every app its own fresh state', async () => {
    const first = createApp();
    await call(first, 'POST', '/cart/items', { token: 'token-alice', body: { productId: 'p-pen', quantity: 1 } });
    await call(first, 'POST', '/orders', { token: 'token-alice' });
    const second = await call<ProductBody>(createApp(), 'GET', '/products/p-pen');
    expect(second.body.stock).toBe(200);
  });

  it('answers unknown routes with a JSON not_found error', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/nothing-here');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });
});
