import { Hono } from 'hono';
import { authenticate, requireAdmin } from '../shared/auth.ts';
import { ApiError } from '../shared/errors.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { lowStockReport, salesReport, topProductsReport } from './logic.ts';

const DEFAULT_LOW_STOCK_THRESHOLD = 10;
const MAX_LOW_STOCK_THRESHOLD = 1000;
const DEFAULT_TOP_PRODUCTS_LIMIT = 3;
const MAX_TOP_PRODUCTS_LIMIT = 20;

function parseThreshold(raw: string | undefined): number {
  if (raw === undefined) {
    return DEFAULT_LOW_STOCK_THRESHOLD;
  }
  const value = Number(raw);
  if (!/^[0-9]+$/.test(raw) || value > MAX_LOW_STOCK_THRESHOLD) {
    throw new ApiError(422, 'invalid_input', `threshold must be an integer from 0 to ${MAX_LOW_STOCK_THRESHOLD}`);
  }
  return value;
}

function parseTopProductsLimit(raw: string | undefined): number {
  if (raw === undefined) {
    return DEFAULT_TOP_PRODUCTS_LIMIT;
  }
  const value = Number(raw);
  if (!/^[0-9]+$/.test(raw) || value < 1 || value > MAX_TOP_PRODUCTS_LIMIT) {
    throw new ApiError(422, 'invalid_input', `limit must be an integer from 1 to ${MAX_TOP_PRODUCTS_LIMIT}`);
  }
  return value;
}

export function reportRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/admin/reports/sales', authenticate(state), requireAdmin, (c) => c.json(salesReport(state)));

  router.get('/admin/reports/low-stock', authenticate(state), requireAdmin, (c) => {
    const threshold = parseThreshold(c.req.query('threshold'));
    return c.json(lowStockReport(state, threshold));
  });

  router.get('/admin/reports/top-products', authenticate(state), requireAdmin, (c) => {
    const limit = parseTopProductsLimit(c.req.query('limit'));
    return c.json(topProductsReport(state, limit));
  });

  return router;
}
