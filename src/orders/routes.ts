import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { createOrder, findVisibleOrder, listOrders } from './logic.ts';

export function orderRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.post('/orders', auth, (c) => c.json(createOrder(state, c.get('user').id), 201));

  router.get('/orders', auth, (c) => c.json({ orders: listOrders(state, c.get('user').id) }));

  router.get('/orders/:id', auth, (c) => c.json(findVisibleOrder(state, c.get('user'), c.req.param('id'))));

  return router;
}
