import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import { ApiError } from '../shared/errors.ts';
import { readOptionalJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { optionalTrimmedText } from '../shared/validate.ts';
import { createOrder, findVisibleOrder, listOrderPage, reorder } from './logic.ts';

const MIN_LIMIT = 1;
const MAX_LIMIT = 50;
export const MAX_NOTE_LENGTH = 200;
const DIGITS_PATTERN = /^[0-9]+$/;

function parseLimit(raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const value = Number(raw);
  if (!DIGITS_PATTERN.test(raw) || value < MIN_LIMIT || value > MAX_LIMIT) {
    throw new ApiError(422, 'invalid_input', `limit must be an integer from ${MIN_LIMIT} to ${MAX_LIMIT}`);
  }
  return value;
}

function parseOffset(raw: string | undefined): number {
  if (raw === undefined) {
    return 0;
  }
  if (!DIGITS_PATTERN.test(raw)) {
    throw new ApiError(422, 'invalid_input', 'offset must be an integer of 0 or more');
  }
  return Number(raw);
}

export function orderRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.post('/orders', auth, async (c) => {
    const body = await readOptionalJsonObject(c);
    const note = optionalTrimmedText(body, 'note', MAX_NOTE_LENGTH);
    return c.json(createOrder(state, c.get('user').id, note), 201);
  });

  router.get('/orders', auth, (c) => {
    const limit = parseLimit(c.req.query('limit'));
    const offset = parseOffset(c.req.query('offset'));
    return c.json(listOrderPage(state, c.get('user').id, limit, offset));
  });

  router.get('/orders/:id', auth, (c) => c.json(findVisibleOrder(state, c.get('user'), c.req.param('id'))));

  router.post('/orders/:id/reorder', auth, (c) => c.json(reorder(state, c.get('user').id, c.req.param('id'))));

  return router;
}
