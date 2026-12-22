import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import { readJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { requireTrimmedText } from '../shared/validate.ts';
import { describeAccount, renameAccount } from './logic.ts';

export const MIN_NAME_LENGTH = 1;
export const MAX_NAME_LENGTH = 60;

export function accountRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.get('/account', auth, (c) => c.json(describeAccount(c.get('user'))));

  router.patch('/account', auth, async (c) => {
    const body = await readJsonObject(c);
    const name = requireTrimmedText(body, 'name', MIN_NAME_LENGTH, MAX_NAME_LENGTH);
    return c.json(describeAccount(renameAccount(state.users, c.get('user'), name)));
  });

  return router;
}
