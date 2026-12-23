import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import { refuseOversizedBody, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { listWishlist, removeFromWishlist, saveToWishlist } from './logic.ts';

export function wishlistRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.get('/wishlist', auth, (c) => c.json({ productIds: listWishlist(state, c.get('user').id) }));

  router.put('/wishlist/:productId', auth, async (c) => {
    await refuseOversizedBody(c);
    const productIds = saveToWishlist(state, c.get('user').id, c.req.param('productId'));
    return c.json({ productIds });
  });

  router.delete('/wishlist/:productId', auth, (c) => {
    const productIds = removeFromWishlist(state, c.get('user').id, c.req.param('productId'));
    return c.json({ productIds });
  });

  return router;
}
