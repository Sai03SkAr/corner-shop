import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { addToCart, call, placeOrder, type App, type ErrorBody } from './support.ts';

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

  describe('date range', () => {
    // Orders are placed at the UTC instants given here: two just before the range, the first and last
    // day of January 2026, and one just after it.
    async function seedAroundJanuary(): Promise<App> {
      let now = new Date('2025-12-31T23:59:59.999Z');
      const app = createApp({ now: () => now });
      await placeOrder(app, 'token-alice', 'p-soap', 1);
      now = new Date('2026-01-01T00:00:00.000Z');
      await placeOrder(app, 'token-alice', 'p-tea', 1);
      now = new Date('2026-01-31T23:59:59.999Z');
      await placeOrder(app, 'token-alice', 'p-pen', 1);
      now = new Date('2026-02-01T00:00:00.000Z');
      await placeOrder(app, 'token-alice', 'p-rice', 1);
      return app;
    }

    it('counts every day when no dates are given', async () => {
      const app = await seedAroundJanuary();
      const res = await call<SalesBody>(app, 'GET', '/admin/reports/sales', { token: 'token-admin' });
      expect(res.body).toEqual({ orders: 4, revenuePaise: 49500 });
    });

    
    it('uses from alone as an open-ended start', async () => {
      const app = await seedAroundJanuary();
      const res = await call<SalesBody>(app, 'GET', '/admin/reports/sales?from=2026-01-01', { token: 'token-admin' });
      expect(res.body).toEqual({ orders: 3, revenuePaise: 45000 });
    });

    
    it('accepts the same day as from and to', async () => {
      const app = await seedAroundJanuary();
      const res = await call<SalesBody>(app, 'GET', '/admin/reports/sales?from=2026-01-01&to=2026-01-01', {
        token: 'token-admin',
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ orders: 1, revenuePaise: 25000 });
    });

    it('leaves refunded and cancelled orders out of a date range', async () => {
      const now = new Date('2026-01-05T10:00:00.000Z');
      const app = createApp({ now: () => now });
      const refunded = await placeOrder(app, 'token-alice', 'p-tea', 1);
      await placeOrder(app, 'token-bob', 'p-pen', 2);
      const cancelled = await placeOrder(app, 'token-bob', 'p-lamp', 1);
      await call(app, 'POST', `/orders/${refunded}/refund`, { token: 'token-alice' });
      await call(app, 'POST', `/orders/${cancelled}/cancel`, { token: 'token-bob' });
      const res = await call<SalesBody>(app, 'GET', '/admin/reports/sales?from=2026-01-05&to=2026-01-05', {
        token: 'token-admin',
      });
      expect(res.body).toEqual({ orders: 1, revenuePaise: 4000 });
    });

    it.each([
      'from=2026-02-30',
      'to=2026-02-30',
      'from=2026-1-5',
      'to=2026-13-01',
      'from=2026-01-00',
      'to=2026-01-01T00:00:00Z',
      'from=',
      'to=abc',
    ])('answers 422 invalid_input for %s', async (query) => {
      const res = await call<ErrorBody>(createApp(), 'GET', `/admin/reports/sales?${query}`, { token: 'token-admin' });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('invalid_input');
    });

    it('answers 422 invalid_input when from is later than to', async () => {
      const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/sales?from=2026-02-01&to=2026-01-31', {
        token: 'token-admin',
      });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('invalid_input');
    });

    it('answers 403 forbidden to customers, before checking the dates', async () => {
      const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/sales?from=2026-02-30', {
        token: 'token-alice',
      });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('forbidden');
    });
  });
});

interface LowStockBody {
  threshold: number;
  products: { id: string; name: string; stock: number }[];
}

describe('low-stock report', () => {
  it('defaults to a threshold of 10', async () => {
    const res = await call<LowStockBody>(createApp(), 'GET', '/admin/reports/low-stock', { token: 'token-admin' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ threshold: 10, products: [{ id: 'p-lamp', name: 'Desk Lamp', stock: 5 }] });
  });

  it.skip('lists products at or below the given threshold, lowest stock first', async () => {
    const res = await call<LowStockBody>(createApp(), 'GET', '/admin/reports/low-stock?threshold=40', {
      token: 'token-admin',
    });
    expect(res.body).toEqual({
      threshold: 40,
      products: [
        { id: 'p-lamp', name: 'Desk Lamp', stock: 5 },
        { id: 'p-rice', name: 'Basmati Rice', stock: 25 },
        { id: 'p-tea', name: 'Assam Tea', stock: 40 },
      ],
    });
  });

  it('returns an empty list when nothing is at or below the threshold', async () => {
    const res = await call<LowStockBody>(createApp(), 'GET', '/admin/reports/low-stock?threshold=0', {
      token: 'token-admin',
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ threshold: 0, products: [] });
  });

  it('accepts the upper bound of 1000 and lists every product', async () => {
    const res = await call<LowStockBody>(createApp(), 'GET', '/admin/reports/low-stock?threshold=1000', {
      token: 'token-admin',
    });
    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(6);
  });

  
  it.each(['-1', '1001', 'abc', '1.5', ''])('answers 422 invalid_input for threshold %j', async (value) => {
    const res = await call<ErrorBody>(createApp(), 'GET', `/admin/reports/low-stock?threshold=${value}`, {
      token: 'token-admin',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('answers 403 forbidden to customers, before checking the threshold', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/low-stock?threshold=abc', {
      token: 'token-alice',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('answers 401 without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/low-stock');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });
});

interface TopProductsBody {
  products: { productId: string; name: string; units: number }[];
}

describe('top-products report', () => {
  it('returns an empty list for a fresh shop', async () => {
    const res = await call<TopProductsBody>(createApp(), 'GET', '/admin/reports/top-products', {
      token: 'token-admin',
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ products: [] });
  });

  it('ranks products by units sold across placed orders, most units first', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 2);
    await placeOrder(app, 'token-bob', 'p-tea', 1);
    await placeOrder(app, 'token-bob', 'p-pen', 5);
    const res = await call<TopProductsBody>(app, 'GET', '/admin/reports/top-products', { token: 'token-admin' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      products: [
        { productId: 'p-pen', name: 'Gel Pen', units: 5 },
        { productId: 'p-tea', name: 'Assam Tea', units: 3 },
      ],
    });
  });

  it('does not count refunded or cancelled orders', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    const refunded = await placeOrder(app, 'token-bob', 'p-lamp', 4);
    const cancelled = await placeOrder(app, 'token-bob', 'p-rice', 3);
    await call(app, 'POST', `/orders/${refunded}/refund`, { token: 'token-bob' });
    await call(app, 'POST', `/orders/${cancelled}/cancel`, { token: 'token-bob' });
    const res = await call<TopProductsBody>(app, 'GET', '/admin/reports/top-products', { token: 'token-admin' });
    expect(res.body).toEqual({ products: [{ productId: 'p-tea', name: 'Assam Tea', units: 1 }] });
  });

  it('orders equal units by product id, A to Z', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-pen', 2);
    await placeOrder(app, 'token-alice', 'p-book', 2);
    await placeOrder(app, 'token-alice', 'p-soap', 2);
    const res = await call<TopProductsBody>(app, 'GET', '/admin/reports/top-products', { token: 'token-admin' });
    expect(res.body.products.map((p) => p.productId)).toEqual(['p-book', 'p-pen', 'p-soap']);
  });

  it('leaves out products with no units sold', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    const res = await call<TopProductsBody>(app, 'GET', '/admin/reports/top-products', { token: 'token-admin' });
    expect(res.body.products).toHaveLength(1);
    expect(res.body.products[0]?.productId).toBe('p-tea');
  });

  it('defaults to the top 3 products', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 4);
    await placeOrder(app, 'token-alice', 'p-rice', 3);
    await placeOrder(app, 'token-alice', 'p-soap', 2);
    await placeOrder(app, 'token-alice', 'p-pen', 1);
    const res = await call<TopProductsBody>(app, 'GET', '/admin/reports/top-products', { token: 'token-admin' });
    expect(res.body.products.map((p) => p.productId)).toEqual(['p-tea', 'p-rice', 'p-soap']);
  });

  it('honours limit=1', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    await placeOrder(app, 'token-alice', 'p-rice', 2);
    const res = await call<TopProductsBody>(app, 'GET', '/admin/reports/top-products?limit=1', {
      token: 'token-admin',
    });
    expect(res.status).toBe(200);
    expect(res.body.products).toEqual([{ productId: 'p-rice', name: 'Basmati Rice', units: 2 }]);
  });

  it('accepts the upper bound of limit=20', async () => {
    const res = await call<TopProductsBody>(createApp(), 'GET', '/admin/reports/top-products?limit=20', {
      token: 'token-admin',
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ products: [] });
  });

  it.each(['0', '21', '-1', 'abc', '1.5', ''])('answers 422 invalid_input for limit %j', async (value) => {
    const res = await call<ErrorBody>(createApp(), 'GET', `/admin/reports/top-products?limit=${value}`, {
      token: 'token-admin',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('answers 403 forbidden to customers, before checking the limit', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/top-products?limit=abc', {
      token: 'token-alice',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('answers 401 without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/top-products');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });
});

interface CategoriesBody {
  categories: { category: string; units: number; revenuePaise: number }[];
}

describe('category sales report', () => {
  it('returns an empty list for a fresh shop', async () => {
    const res = await call<CategoriesBody>(createApp(), 'GET', '/admin/reports/categories', {
      token: 'token-admin',
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ categories: [] });
  });

  it('lists categories A to Z with units and revenue summed over placed orders', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-pen', 2);
    await placeOrder(app, 'token-bob', 'p-book', 1);
    await placeOrder(app, 'token-bob', 'p-pen', 1);
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    const res = await call<CategoriesBody>(app, 'GET', '/admin/reports/categories', { token: 'token-admin' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      categories: [
        { category: 'grocery', units: 1, revenuePaise: 25000 },
        { category: 'stationery', units: 4, revenuePaise: 15900 },
      ],
    });
  });

  it('leaves out categories with no sales', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    const res = await call<CategoriesBody>(app, 'GET', '/admin/reports/categories', { token: 'token-admin' });
    expect(res.body.categories.map((c) => c.category)).toEqual(['grocery']);
  });

  it('counts line totals before any coupon discount', async () => {
    const app = createApp();
    await addToCart(app, 'token-alice', 'p-tea', 2);
    await call(app, 'POST', '/cart/coupon', { token: 'token-alice', body: { code: 'WELCOME10' } });
    await call(app, 'POST', '/orders', { token: 'token-alice' });
    const res = await call<CategoriesBody>(app, 'GET', '/admin/reports/categories', { token: 'token-admin' });
    expect(res.body).toEqual({ categories: [{ category: 'grocery', units: 2, revenuePaise: 50000 }] });
  });

  it('does not count refunded or cancelled orders', async () => {
    const app = createApp();
    await placeOrder(app, 'token-alice', 'p-tea', 1);
    const refunded = await placeOrder(app, 'token-bob', 'p-lamp', 1);
    const cancelled = await placeOrder(app, 'token-bob', 'p-pen', 2);
    await call(app, 'POST', `/orders/${refunded}/refund`, { token: 'token-bob' });
    await call(app, 'POST', `/orders/${cancelled}/cancel`, { token: 'token-bob' });
    const res = await call<CategoriesBody>(app, 'GET', '/admin/reports/categories', { token: 'token-admin' });
    expect(res.body).toEqual({ categories: [{ category: 'grocery', units: 1, revenuePaise: 25000 }] });
  });

  it('answers 403 forbidden to customers', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/categories', { token: 'token-alice' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('answers 401 without a token', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/admin/reports/categories');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });
});
