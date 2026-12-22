import { Hono } from 'hono';
import { authenticate, requireAdmin } from '../shared/auth.ts';
import { ApiError, notFoundError } from '../shared/errors.ts';
import { readJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { requireInteger } from '../shared/validate.ts';
import { findProduct, listProducts, listProductsInCategory, listProductsInPriceRange, listProductsNamed, type PriceRange, restockProduct, type PriceSort, setProductPrice, sortByPrice } from './logic.ts';

const MIN_PRICE_PAISE = 1;
const MAX_PRICE_PAISE = 10_000_000;
const MIN_RESTOCK_QUANTITY = 1;
const MAX_RESTOCK_QUANTITY = 1000;
const MAX_NAME_QUERY_LENGTH = 50;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

function parseSort(raw: string | undefined): PriceSort | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === 'price_asc' || raw === 'price_desc') {
    return raw;
  }
  throw new ApiError(422, 'invalid_input', 'sort must be price_asc or price_desc');
}

function parseNameQuery(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_QUERY_LENGTH) {
    throw new ApiError(422, 'invalid_input', `q must be 1 to ${MAX_NAME_QUERY_LENGTH} characters after trimming`);
  }
  return trimmed;
}

function parsePaise(name: string, raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!WHOLE_NUMBER_PATTERN.test(raw)) {
    throw new ApiError(422, 'invalid_input', `${name} must be a whole number of 0 or more`);
  }
  return Number(raw);
}

function parsePriceRange(rawMin: string | undefined, rawMax: string | undefined): PriceRange {
  const range: PriceRange = { minPaise: parsePaise('minPaise', rawMin), maxPaise: parsePaise('maxPaise', rawMax) };
  if (range.minPaise !== undefined && range.maxPaise !== undefined && range.minPaise >= range.maxPaise) {
    throw new ApiError(422, 'invalid_input', 'minPaise must not be above maxPaise');
  }
  return range;
}

export function productRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/products', (c) => {
    const category = c.req.query('category');
    const sort = parseSort(c.req.query('sort'));
    const nameQuery = parseNameQuery(c.req.query('q'));
    const priceRange = parsePriceRange(c.req.query('minPaise'), c.req.query('maxPaise'));
    if (category !== undefined && category.length === 0) {
      throw new ApiError(422, 'invalid_input', 'category must not be empty');
    }
    const filtered = category === undefined ? listProducts(state) : listProductsInCategory(state, category);
    const named = nameQuery === undefined ? filtered : listProductsNamed(filtered, nameQuery);
    const inRange = listProductsInPriceRange(named, priceRange);
    return c.json({ products: sort === undefined ? inRange : sortByPrice(inRange, sort) });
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

  router.post('/admin/products/:id/restock', authenticate(state), requireAdmin, async (c) => {
    const body = await readJsonObject(c);
    const quantity = requireInteger(body, 'quantity', MIN_RESTOCK_QUANTITY, MAX_RESTOCK_QUANTITY);
    return c.json(restockProduct(state, c.req.param('id'), quantity));
  });

  return router;
}
