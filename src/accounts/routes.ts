import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import type { AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { describeAccount } from './logic.ts';

export function accountRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/account', authenticate(state), (c) => c.json(describeAccount(c.get('user'))));

  return router;
}
