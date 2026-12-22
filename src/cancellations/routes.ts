import { Hono } from 'hono';
import { findVisibleOrder } from '../orders/logic.ts';
import { authenticate } from '../shared/auth.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { cancelOrder } from './logic.ts';

export function cancellationRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.post('/orders/:id/cancel', auth, (c) => {
    const order = findVisibleOrder(state, c.get('user'), c.req.param('id'));
    return c.json(cancelOrder(state, order));
  });

  return router;
}
