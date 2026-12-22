import { Hono } from 'hono';
import { notFoundError } from '../shared/errors.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { findProduct, listProducts } from './logic.ts';

export function productRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/products', (c) => c.json({ products: listProducts(state) }));

  router.get('/products/:id', (c) => {
    const product = findProduct(state, c.req.param('id'));
    if (product === undefined) {
      throw notFoundError('Product not found');
    }
    return c.json(product);
  });

  return router;
}
