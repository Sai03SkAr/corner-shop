import { Hono } from 'hono';
import { authenticate, requireAdmin } from '../shared/auth.ts';
import { ApiError } from '../shared/errors.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { lowStockReport, salesReport } from './logic.ts';

const DEFAULT_LOW_STOCK_THRESHOLD = 10;
const MAX_LOW_STOCK_THRESHOLD = 1000;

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

export function reportRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/admin/reports/sales', authenticate(state), requireAdmin, (c) => c.json(salesReport(state)));

  router.get('/admin/reports/low-stock', authenticate(state), requireAdmin, (c) => {
    const threshold = parseThreshold(c.req.query('threshold'));
    return c.json(lowStockReport(state, threshold));
  });

  return router;
}
