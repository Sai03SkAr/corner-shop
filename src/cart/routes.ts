import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import { readJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { requireInteger, requireText } from '../shared/validate.ts';
import { addItem, clearCart, describeCart, removeItem, setQuantity } from './logic.ts';

export const MAX_ADD_QUANTITY = 50;
export const MAX_LINE_QUANTITY = 50;

export function cartRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.get('/cart', auth, (c) => c.json(describeCart(state, c.get('user').id)));

  router.post('/cart/items', auth, async (c) => {
    const body = await readJsonObject(c);
    const productId = requireText(body, 'productId');
    const quantity = requireInteger(body, 'quantity', 1, MAX_ADD_QUANTITY);
    const userId = c.get('user').id;
    addItem(state, userId, productId, quantity);
    return c.json(describeCart(state, userId));
  });

  router.delete('/cart', auth, (c) => {
    const userId = c.get('user').id;
    clearCart(state, userId);
    return c.json(describeCart(state, userId));
  });

  router.delete('/cart/items/:productId', auth, (c) => {
    const userId = c.get('user').id;
    removeItem(state, userId, c.req.param('productId'));
    return c.json(describeCart(state, userId));
  });

  router.patch('/cart/items/:productId', auth, async (c) => {
    const body = await readJsonObject(c);
    const quantity = requireInteger(body, 'quantity', 0, MAX_LINE_QUANTITY);
    const userId = c.get('user').id;
    setQuantity(state, userId, c.req.param('productId'), quantity);
    return c.json(describeCart(state, userId));
  });

  return router;
}
