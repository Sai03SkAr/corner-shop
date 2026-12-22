import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { discountFor, findCoupon } from '../src/coupons/logic.ts';
import { addToCart, call, type App, type CartBody, type ErrorBody, type OrderBody } from './support.ts';

const alice = 'token-alice';
const lastValidInstant = new Date('2027-01-05T23:59:59.999Z');
const firstExpiredInstant = new Date('2027-01-06T00:00:00.000Z');

function appWithClock(start: Date): { app: App; setNow: (next: Date) => void } {
  let current = start;
  const app = createApp({ now: () => current });
  return {
    app,
    setNow: (next) => {
      current = next;
    },
  };
}

describe('coupons', () => {
  it('applies WELCOME10 as ten percent off the subtotal', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 2);
    const res = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      subtotalPaise: 50000,
      discountPaise: 5000,
      totalPaise: 45000,
      coupon: 'WELCOME10',
    });
  });

  it('rounds the discount down to a whole paise', () => {
    const coupon = findCoupon('WELCOME10');
    expect(coupon).toBeDefined();
    if (coupon !== undefined) {
      expect(discountFor(coupon, 1999)).toBe(199);
      expect(discountFor(coupon, 9)).toBe(0);
    }
  });

  it('keeps the coupon when items change', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    await addToCart(app, alice, 'p-book', 1);
    const res = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(res.body).toMatchObject({ coupon: 'WELCOME10', discountPaise: 990, totalPaise: 8910 });
  });

  it('answers 404 coupon_not_found for an unknown code', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/coupon', { token: alice, body: { code: 'NOPE' } });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('coupon_not_found');
  });

  it('treats codes as case-sensitive', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/coupon', { token: alice, body: { code: 'welcome10' } });
    expect(res.status).toBe(404);
  });

  it('answers 422 invalid_input for a missing or non-string code', async () => {
    const app = createApp();
    const missing = await call<ErrorBody>(app, 'POST', '/cart/coupon', { token: alice, body: {} });
    const wrongType = await call<ErrorBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 10 } });
    expect(missing.status).toBe(422);
    expect(wrongType.status).toBe(422);
  });

  it('requires authentication', async () => {
    const res = await call<ErrorBody>(createApp(), 'POST', '/cart/coupon', { body: { code: 'WELCOME10' } });
    expect(res.status).toBe(401);
  });

  it('takes 20000 paise off FLAT200 when the subtotal is at least 100000', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 2);
    await addToCart(app, alice, 'p-lamp', 1);
    const res = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'FLAT200' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ subtotalPaise: 179900, discountPaise: 20000, totalPaise: 159900, coupon: 'FLAT200' });
  });

  it('qualifies FLAT200 at exactly 100000 paise', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 4);
    const res = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'FLAT200' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ subtotalPaise: 100000, discountPaise: 20000, totalPaise: 80000 });
  });

  it('answers 409 coupon_minimum for FLAT200 below the minimum and does not apply it', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 3);
    const res = await call<ErrorBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'FLAT200' } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('coupon_minimum');
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body.coupon).toBeNull();
  });

  it('keeps the earlier coupon when FLAT200 is refused for the minimum', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 3);
    await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    const refused = await call<ErrorBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'FLAT200' } });
    expect(refused.status).toBe(409);
    const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(cart.body).toMatchObject({ coupon: 'WELCOME10', discountPaise: 7500 });
  });

  it('zeroes FLAT200 below the minimum and restores it when the cart rises again', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 4);
    await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'FLAT200' } });
    const dropped = await call<CartBody>(app, 'PATCH', '/cart/items/p-tea', { token: alice, body: { quantity: 3 } });
    expect(dropped.body).toMatchObject({ coupon: 'FLAT200', discountPaise: 0, totalPaise: 75000 });
    const restored = await call<CartBody>(app, 'PATCH', '/cart/items/p-tea', { token: alice, body: { quantity: 4 } });
    expect(restored.body).toMatchObject({ coupon: 'FLAT200', discountPaise: 20000, totalPaise: 80000 });
  });

  it('keeps WELCOME10 working without a minimum', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-pen', 1);
    const res = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ subtotalPaise: 2000, discountPaise: 200, totalPaise: 1800 });
  });

  it('applies FLAT200 minimum and amount in discountFor', () => {
    const coupon = findCoupon('FLAT200');
    expect(coupon).toBeDefined();
    if (coupon !== undefined) {
      expect(discountFor(coupon, 99999)).toBe(0);
      expect(discountFor(coupon, 100000)).toBe(20000);
    }
  });

  it('only discounts the cart of the customer who applied it', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    const res = await call<CartBody>(app, 'GET', '/cart', { token: 'token-bob' });
    expect(res.body.coupon).toBeNull();
  });

  describe('removing a coupon', () => {
    it('removes the coupon and returns the cart with no discount', async () => {
      const app = createApp();
      await addToCart(app, alice, 'p-tea', 2);
      await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
      const res = await call<CartBody>(app, 'DELETE', '/cart/coupon', { token: alice });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ subtotalPaise: 50000, discountPaise: 0, totalPaise: 50000, coupon: null });
    });

    it('answers 409 no_coupon when the cart has no coupon', async () => {
      const app = createApp();
      await addToCart(app, alice, 'p-tea', 2);
      const res = await call<ErrorBody>(app, 'DELETE', '/cart/coupon', { token: alice });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('no_coupon');
    });

    it('leaves the cart lines untouched', async () => {
      const app = createApp();
      await addToCart(app, alice, 'p-tea', 2);
      await addToCart(app, alice, 'p-book', 1);
      await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
      const before = await call<CartBody>(app, 'GET', '/cart', { token: alice });
      const res = await call<CartBody>(app, 'DELETE', '/cart/coupon', { token: alice });
      expect(res.body.lines).toEqual(before.body.lines);
    });

    it('allows the same coupon to be applied again afterwards', async () => {
      const app = createApp();
      await addToCart(app, alice, 'p-tea', 2);
      await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
      await call(app, 'DELETE', '/cart/coupon', { token: alice });
      const res = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ discountPaise: 5000, coupon: 'WELCOME10' });
    });

    it('changes only the caller cart', async () => {
      const app = createApp();
      await addToCart(app, alice, 'p-tea', 2);
      await addToCart(app, 'token-bob', 'p-tea', 2);
      await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
      await call(app, 'POST', '/cart/coupon', { token: 'token-bob', body: { code: 'WELCOME10' } });
      await call(app, 'DELETE', '/cart/coupon', { token: alice });
      const bob = await call<CartBody>(app, 'GET', '/cart', { token: 'token-bob' });
      expect(bob.body).toMatchObject({ discountPaise: 5000, coupon: 'WELCOME10' });
    });
  });

  describe('NEWYEAR25', () => {
    it('takes 25% off the subtotal, rounded down to a whole paise', () => {
      const coupon = findCoupon('NEWYEAR25');
      expect(coupon).toBeDefined();
      if (coupon !== undefined) {
        expect(discountFor(coupon, 1999)).toBe(499);
        expect(discountFor(coupon, 52000)).toBe(13000);
      }
    });

    it('applies up to and including 2027-01-05T23:59:59.999Z', async () => {
      const { app } = appWithClock(lastValidInstant);
      await addToCart(app, alice, 'p-tea', 2);
      const res = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'NEWYEAR25' } });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ subtotalPaise: 50000, discountPaise: 12500, totalPaise: 37500, coupon: 'NEWYEAR25' });
    });

    it('answers 409 coupon_expired when applied later and keeps the coupon already on the cart', async () => {
      const { app, setNow } = appWithClock(lastValidInstant);
      await addToCart(app, alice, 'p-tea', 2);
      await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
      setNow(firstExpiredInstant);
      const res = await call<ErrorBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'NEWYEAR25' } });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('coupon_expired');
      const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
      expect(cart.body).toMatchObject({ coupon: 'WELCOME10', discountPaise: 5000 });
    });

    it('keeps NEWYEAR25 on the cart after expiry with discountPaise 0', async () => {
      const { app, setNow } = appWithClock(lastValidInstant);
      await addToCart(app, alice, 'p-tea', 2);
      await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'NEWYEAR25' } });
      setNow(firstExpiredInstant);
      const res = await call<CartBody>(app, 'GET', '/cart', { token: alice });
      expect(res.body).toMatchObject({ subtotalPaise: 50000, discountPaise: 0, totalPaise: 50000, coupon: 'NEWYEAR25' });
    });

    it('answers 409 coupon_expired at checkout, creating no order and keeping cart and stock', async () => {
      const { app, setNow } = appWithClock(lastValidInstant);
      await addToCart(app, alice, 'p-tea', 2);
      await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'NEWYEAR25' } });
      setNow(firstExpiredInstant);
      const res = await call<ErrorBody>(app, 'POST', '/orders', { token: alice });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('coupon_expired');
      const orders = await call<{ orders: OrderBody[] }>(app, 'GET', '/orders', { token: alice });
      expect(orders.body.orders).toEqual([]);
      const cart = await call<CartBody>(app, 'GET', '/cart', { token: alice });
      expect(cart.body).toMatchObject({ coupon: 'NEWYEAR25' });
      expect(cart.body.lines).toHaveLength(1);
      const product = await call<{ stock: number }>(app, 'GET', '/products/p-tea');
      expect(product.body.stock).toBe(41);
    });

    it('leaves other coupons working after NEWYEAR25 has expired', async () => {
      const { app } = appWithClock(firstExpiredInstant);
      await addToCart(app, alice, 'p-tea', 4);
      const welcome = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
      expect(welcome.status).toBe(200);
      expect(welcome.body).toMatchObject({ discountPaise: 10000, coupon: 'WELCOME10' });
      const flat = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'FLAT200' } });
      expect(flat.status).toBe(200);
      expect(flat.body).toMatchObject({ discountPaise: 20000, coupon: 'FLAT200' });
    });
  });
});
