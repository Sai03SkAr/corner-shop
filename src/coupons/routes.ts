import { Hono } from 'hono';
import { describeCart, getCart } from '../cart/logic.ts';
import { authenticate } from '../shared/auth.ts';
import { ApiError } from '../shared/errors.ts';
import { readJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { requireText } from '../shared/validate.ts';
import { findCoupon } from './logic.ts';

export function couponRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.post('/cart/coupon', auth, async (c) => {
    const body = await readJsonObject(c);
    const coupon = findCoupon(requireText(body, 'code'));
    if (coupon === undefined) {
      throw new ApiError(404, 'coupon_not_found', 'Coupon not found');
    }
    const userId = c.get('user').id;
    getCart(state, userId).coupon = coupon.code;
    return c.json(describeCart(state, userId));
  });

  return router;
}
