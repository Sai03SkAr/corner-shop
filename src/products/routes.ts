import { Hono } from 'hono';
import { authenticate, requireAdmin } from '../shared/auth.ts';
import { ApiError, notFoundError } from '../shared/errors.ts';
import { readJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { requireInteger } from '../shared/validate.ts';
import { findProduct, listProducts, listProductsInCategory, type PriceSort, setProductPrice, sortByPrice } from './logic.ts';

const MIN_PRICE_PAISE = 1;
const MAX_PRICE_PAISE = 10_000_000;

function parseSort(raw: string | undefined): PriceSort | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === 'price_asc' || raw === 'price_desc') {
    return raw;
  }
  throw new ApiError(422, 'invalid_input', 'sort must be price_asc or price_desc');
}

export function productRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/products', (c) => {
    const category = c.req.query('category');
    const sort = parseSort(c.req.query('sort'));
    if (category !== undefined && category.length === 0) {
      throw new ApiError(422, 'invalid_input', 'category must not be empty');
    }
    const filtered = category === undefined ? listProducts(state) : listProductsInCategory(state, category);
    return c.json({ products: sort === undefined ? filtered : sortByPrice(filtered, sort) });
  });

  router.get('/products/:id', (c) => {
    const product = findProduct(state, c.req.param('id'));
    if (product === undefined) {
      throw notFoundError('Product not found');
    }
    return c.json(product);
  });

  router.patch('/admin/products/:id/price', authenticate(state), requireAdmin, async (c) => {
    const body = await readJsonObject(c);
    const pricePaise = requireInteger(body, 'pricePaise', MIN_PRICE_PAISE, MAX_PRICE_PAISE);
    return c.json(setProductPrice(state, c.req.param('id'), pricePaise));
  });

  return router;
}
