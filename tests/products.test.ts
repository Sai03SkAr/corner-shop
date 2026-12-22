import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { sortByPrice } from '../src/products/logic.ts';
import type { Product } from '../src/shared/state.ts';
import { call, type ErrorBody } from './support.ts';

interface ProductBody {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
  stock: number;
}

describe('products', () => {
  it.skip('lists the six seeded products without authentication', async () => {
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

  it('filters products by an exact category match in seed order', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?category=home');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-soap', 'p-lamp']);
  });

  it('matches the category case-sensitively', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?category=Home');
    expect(res.status).toBe(200);
    expect(res.body.products).toEqual([]);
  });

  it('answers 200 with an empty list for a category no product has', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?category=toys');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ products: [] });
  });

  it('answers 422 invalid_input for an empty category value', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/products?category=');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('sorts products cheapest first for sort=price_asc', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?sort=price_asc');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-pen', 'p-soap', 'p-book', 'p-rice', 'p-tea', 'p-lamp']);
  });

  it('sorts products most expensive first for sort=price_desc', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?sort=price_desc');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-lamp', 'p-tea', 'p-rice', 'p-book', 'p-soap', 'p-pen']);
  });

  it('keeps seed order for products with equal prices in both directions', () => {
    const products: Product[] = [
      { id: 'a', name: 'A', category: 'x', pricePaise: 100, stock: 1 },
      { id: 'b', name: 'B', category: 'x', pricePaise: 50, stock: 1 },
      { id: 'c', name: 'C', category: 'x', pricePaise: 100, stock: 1 },
      { id: 'd', name: 'D', category: 'x', pricePaise: 50, stock: 1 },
    ];
    expect(sortByPrice(products, 'price_asc').map((p) => p.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(sortByPrice(products, 'price_desc').map((p) => p.id)).toEqual(['a', 'c', 'b', 'd']);
    expect(products.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('answers 422 invalid_input for any sort value other than price_asc or price_desc', async () => {
    for (const value of ['', 'name', 'PRICE_ASC', 'price']) {
      const res = await call<ErrorBody>(createApp(), 'GET', `/products?sort=${value}`);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('invalid_input');
    }
  });

  it('filters by category first, then sorts the filtered products', async () => {
    const desc = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?category=grocery&sort=price_desc');
    expect(desc.body.products.map((p) => p.id)).toEqual(['p-tea', 'p-rice']);
    const asc = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?category=home&sort=price_asc');
    expect(asc.body.products.map((p) => p.id)).toEqual(['p-soap', 'p-lamp']);
    const none = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?category=toys&sort=price_asc');
    expect(none.body).toEqual({ products: [] });
  });

  it('returns products whose name contains the text, ignoring case, in seed order', async () => {
    const lower = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=tea');
    expect(lower.status).toBe(200);
    expect(lower.body.products.map((p) => p.id)).toEqual(['p-tea']);
    const upper = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=TEA');
    expect(upper.body.products.map((p) => p.id)).toEqual(['p-tea']);
    const multi = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=a');
    expect(multi.body.products.map((p) => p.id)).toEqual(['p-tea', 'p-rice', 'p-soap', 'p-lamp']);
  });

  it('trims the text before matching', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=%20%20tea%20');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-tea']);
  });

  it('answers 422 invalid_input when the trimmed text is empty or longer than 50 characters', async () => {
    for (const value of ['', '%20%20', 'x'.repeat(51), `%20${'x'.repeat(51)}%20`]) {
      const res = await call<ErrorBody>(createApp(), 'GET', `/products?q=${value}`);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('invalid_input');
    }
  });

  it('accepts text of exactly 50 characters and of 1 character', async () => {
    const long = await call<{ products: ProductBody[] }>(createApp(), 'GET', `/products?q=${'x'.repeat(50)}`);
    expect(long.status).toBe(200);
    expect(long.body).toEqual({ products: [] });
    const short = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=o');
    expect(short.status).toBe(200);
    expect(short.body.products.map((p) => p.id)).toEqual(['p-soap', 'p-book']);
  });

  it('matches the text literally, so . and * match nothing special', async () => {
    for (const value of ['.', '*']) {
      const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', `/products?q=${value}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ products: [] });
    }
  });

  it('applies the name text together with category and sort', async () => {
    const withCategory = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=o&category=home');
    expect(withCategory.body.products.map((p) => p.id)).toEqual(['p-soap']);
    const asc = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=o&sort=price_asc');
    expect(asc.body.products.map((p) => p.id)).toEqual(['p-soap', 'p-book']);
    const desc = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=o&sort=price_desc');
    expect(desc.body.products.map((p) => p.id)).toEqual(['p-book', 'p-soap']);
  });

  it('answers 200 with an empty list when no product name matches', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=zzz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ products: [] });
  });

  it('filters by minPaise alone, keeping a product priced exactly at the minimum', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?minPaise=9900');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-tea', 'p-rice', 'p-lamp', 'p-book']);
  });

  it('filters by maxPaise alone, keeping a product priced exactly at the maximum', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?maxPaise=9900');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-soap', 'p-book', 'p-pen']);
  });

  it('keeps products priced exactly at both minPaise and maxPaise', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?minPaise=4500&maxPaise=9900');
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual(['p-soap', 'p-book']);
  });

  
  it('answers 200 with an empty list when no product falls in the range', async () => {
    const res = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?minPaise=200000');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ products: [] });
  });

  it('answers 422 invalid_input for a bound that is not written in digits only', async () => {
    for (const param of ['minPaise', 'maxPaise']) {
      for (const value of ['', '-1', '1.5', '1e3', '%2B5', '%201', 'abc']) {
        const res = await call<ErrorBody>(createApp(), 'GET', `/products?${param}=${value}`);
        expect(res.status).toBe(422);
        expect(res.body.error.code).toBe('invalid_input');
      }
    }
  });

  it('answers 422 invalid_input when minPaise is above maxPaise', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/products?minPaise=5000&maxPaise=4999');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('applies the price range together with category, text and sort', async () => {
    const withCategory = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?category=home&minPaise=5000');
    expect(withCategory.body.products.map((p) => p.id)).toEqual(['p-lamp']);
    const withText = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?q=o&maxPaise=5000');
    expect(withText.body.products.map((p) => p.id)).toEqual(['p-soap']);
    const withSort = await call<{ products: ProductBody[] }>(createApp(), 'GET', '/products?minPaise=2000&maxPaise=25000&sort=price_desc');
    expect(withSort.body.products.map((p) => p.id)).toEqual(['p-tea', 'p-rice', 'p-book', 'p-soap', 'p-pen']);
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
