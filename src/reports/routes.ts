import { Hono } from 'hono';
import { authenticate, requireAdmin } from '../shared/auth.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { salesReport } from './logic.ts';

export function reportRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/admin/reports/sales', authenticate(state), requireAdmin, (c) => c.json(salesReport(state)));

  return router;
}
