import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { addToCart, call, type CartBody } from './support.ts';

const alice = 'token-alice';

describe('pricing', () => {
  it('sums line totals into the subtotal', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-tea', 1);
    await addToCart(app, alice, 'p-rice', 2);
    const res = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(res.body.lines.map((l) => l.linePaise)).toEqual([25000, 36000]);
    expect(res.body).toMatchObject({ subtotalPaise: 61000, discountPaise: 0, totalPaise: 61000 });
  });

  it('ignores client supplied money fields', async () => {
    const app = createApp();
    await call(app, 'POST', '/cart/items', {
      token: alice,
      body: { productId: 'p-lamp', quantity: 1, unitPaise: 1, totalPaise: 1, discountPaise: 99999 },
    });
    const res = await call<CartBody>(app, 'GET', '/cart', { token: alice });
    expect(res.body).toMatchObject({ subtotalPaise: 129900, discountPaise: 0, totalPaise: 129900 });
  });

  it('discounts a mixed cart from the server subtotal', async () => {
    const app = createApp();
    await addToCart(app, alice, 'p-soap', 3);
    await addToCart(app, alice, 'p-lamp', 1);
    const res = await call<CartBody>(app, 'POST', '/cart/coupon', { token: alice, body: { code: 'WELCOME10' } });
    expect(res.body.discountPaise).toBe(14340);
    expect(res.body.totalPaise).toBe(129060);
  });
});
