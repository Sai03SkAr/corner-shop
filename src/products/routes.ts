import { Hono } from 'hono';
import { ApiError, notFoundError } from '../shared/errors.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { findProduct, listProducts, listProductsInCategory } from './logic.ts';

export function productRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/products', (c) => {
    const category = c.req.query('category');
    if (category === undefined) {
      return c.json({ products: listProducts(state) });
    }
    if (category.length === 0) {
      throw new ApiError(422, 'invalid_input', 'category must not be empty');
    }
    return c.json({ products: listProductsInCategory(state, category) });
  });

  router.get('/products/:id', (c) => {
    const product = findProduct(state, c.req.param('id'));
    if (product === undefined) {
      throw notFoundError('Product not found');
    }
    return c.json(product);
  });

  return router;
}
