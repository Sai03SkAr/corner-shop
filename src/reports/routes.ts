import { Hono } from 'hono';
import { authenticate, requireAdmin } from '../shared/auth.ts';
import { ApiError } from '../shared/errors.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { categorySalesReport, lowStockReport, salesReport, topProductsReport, type SalesRange } from './logic.ts';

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

const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function isCalendarDate(raw: string): boolean {
  if (!DATE_PATTERN.test(raw)) {
    return false;
  }
  const probe = new Date(0);
  probe.setUTCFullYear(Number(raw.slice(0, 4)), Number(raw.slice(5, 7)) - 1, Number(raw.slice(8, 10)));
  return probe.toISOString().slice(0, 10) === raw;
}

function parseDate(raw: string | undefined, name: string): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isCalendarDate(raw)) {
    throw new ApiError(422, 'invalid_input', `${name} must be a real calendar date in the form YYYY-MM-DD`);
  }
  return raw;
}

function parseSalesRange(rawFrom: string | undefined, rawTo: string | undefined): SalesRange {
  const from = parseDate(rawFrom, 'from');
  const to = parseDate(rawTo, 'to');
  if (from !== undefined && to !== undefined && from > to) {
    throw new ApiError(422, 'invalid_input', 'from must not be later than to');
  }
  return { from, to };
}

export function reportRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/admin/reports/sales', authenticate(state), requireAdmin, (c) => {
    const range = parseSalesRange(c.req.query('from'), c.req.query('to'));
    return c.json(salesReport(state, range));
  });

  router.get('/admin/reports/low-stock', authenticate(state), requireAdmin, (c) => {
    const threshold = parseThreshold(c.req.query('threshold'));
    return c.json(lowStockReport(state, threshold));
  });

  router.get('/admin/reports/top-products', authenticate(state), requireAdmin, (c) => {
    const limit = parseTopProductsLimit(c.req.query('limit'));
    return c.json(topProductsReport(state, limit));
  });

  router.get('/admin/reports/categories', authenticate(state), requireAdmin, (c) => {
    return c.json(categorySalesReport(state));
  });

  return router;
}
