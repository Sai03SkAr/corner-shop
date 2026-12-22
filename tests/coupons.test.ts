import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { discountFor, findCoupon } from '../src/coupons/logic.ts';
import { addToCart, call, type CartBody, type ErrorBody } from './support.ts';

const alice = 'token-alice';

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

  it('only discounts the cart of the customer who applied it', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    const res = await call<CartBody>(app, 'GET', '/cart', { token: 'token-bob' });
    expect(res.body.coupon).toBeNull();
  });
});
