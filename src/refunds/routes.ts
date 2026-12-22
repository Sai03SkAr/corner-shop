import { Hono } from 'hono';
import { findVisibleOrder } from '../orders/logic.ts';
import { authenticate } from '../shared/auth.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { refundOrder } from './logic.ts';

export function refundRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.post('/orders/:id/refund', auth, (c) => {
    const order = findVisibleOrder(state, c.get('user'), c.req.param('id'));
    return c.json(refundOrder(state, order));
  });

  return router;
}
