import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import { readJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { requireInteger, requireTrimmedText } from '../shared/validate.ts';
import { addReview, listReviews } from './logic.ts';

const MIN_RATING = 1;
const MAX_RATING = 5;
const MIN_TEXT_LENGTH = 1;
const MAX_TEXT_LENGTH = 500;

export function reviewRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/products/:id/reviews', (c) => c.json(listReviews(state, c.req.param('id'))));

  // The body is checked first, so an invalid body on an unknown product gives 422.
  router.post('/products/:id/reviews', authenticate(state), async (c) => {
    const body = await readJsonObject(c);
    const rating = requireInteger(body, 'rating', MIN_RATING, MAX_RATING);
    const text = requireTrimmedText(body, 'text', MIN_TEXT_LENGTH, MAX_TEXT_LENGTH);
    const review = addReview(state, c.get('user').id, c.req.param('id'), rating, text);
    return c.json(review, 201);
  });

  return router;
}
