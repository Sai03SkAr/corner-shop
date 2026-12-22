import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, placeOrder, type App, type ErrorBody } from './support.ts';

interface ReviewBody {
  customer: string;
  rating: number;
  text: string;
}

interface ReviewListBody {
  reviews: ReviewBody[];
  averageRating: number | null;
}

const alice = 'token-alice';
const bob = 'token-bob';
const admin = 'token-admin';

function postReview<T = ReviewBody>(app: App, token: string, productId: string, body: unknown) {
  return call<T>(app, 'POST', `/products/${productId}/reviews`, { token, body });
}

describe('product reviews', () => {
  it('creates a review for a buyer and answers 201 with customer, rating and text', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-tea', 1);
    const res = await postReview(app, alice, 'p-tea', { rating: 4, text: 'Lovely tea' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ customer: 'alice', rating: 4, text: 'Lovely tea' });
  });

  it('answers 422 invalid_input for a rating that is not a whole number from 1 to 5', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-tea', 1);
    const bodies: unknown[] = [{ text: 'ok' }, { rating: 0, text: 'ok' }, { rating: 6, text: 'ok' }, { rating: 2.5, text: 'ok' }, { rating: '4', text: 'ok' }, { rating: null, text: 'ok' }];
    for (const body of bodies) {
      const res = await postReview<ErrorBody>(app, alice, 'p-tea', body);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('invalid_input');
    }
  });

  it('trims the text and answers 422 invalid_input when it is blank or longer than 500 characters', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-tea', 1);
    const blank = await postReview<ErrorBody>(app, alice, 'p-tea', { rating: 4, text: '   ' });
    const tooLong = await postReview<ErrorBody>(app, alice, 'p-tea', { rating: 4, text: 'a'.repeat(501) });
    expect(blank.status).toBe(422);
    expect(blank.body.error.code).toBe('invalid_input');
    expect(tooLong.status).toBe(422);
    expect(tooLong.body.error.code).toBe('invalid_input');
    const res = await postReview(app, alice, 'p-tea', { rating: 4, text: '  Nice  ' });
    expect(res.status).toBe(201);
    expect(res.body.text).toBe('Nice');
  });

  it('accepts text of exactly 500 characters', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-tea', 1);
    const res = await postReview(app, alice, 'p-tea', { rating: 5, text: 'a'.repeat(500) });
    expect(res.status).toBe(201);
    expect(res.body.text).toHaveLength(500);
  });

  it('answers 403 not_purchased when the customer has no placed order for the product', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-pen', 1);
    const res = await postReview<ErrorBody>(app, alice, 'p-tea', { rating: 4, text: 'Never bought it' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('not_purchased');
  });

  it('answers 403 not_purchased when the only order for the product is no longer placed', async () => {
    const app = createApp();
    const orderId = await placeOrder(app, alice, 'p-tea', 1);
    await call(app, 'POST', `/orders/${orderId}/cancel`, { token: alice });
    const res = await postReview<ErrorBody>(app, alice, 'p-tea', { rating: 4, text: 'Cancelled order' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('not_purchased');
  });

  it('allows one review per customer per product and answers 409 already_reviewed for a second', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-tea', 1);
    await placeOrder(app, bob, 'p-tea', 1);
    const first = await postReview(app, alice, 'p-tea', { rating: 4, text: 'First' });
    const second = await postReview<ErrorBody>(app, alice, 'p-tea', { rating: 5, text: 'Second' });
    const other = await postReview(app, bob, 'p-tea', { rating: 3, text: 'Bob too' });
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('already_reviewed');
    expect(other.status).toBe(201);
  });

  it('lists reviews publicly, oldest first, with the average rounded to one decimal place', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-tea', 1);
    await placeOrder(app, bob, 'p-tea', 1);
    await placeOrder(app, admin, 'p-tea', 1);
    await postReview(app, alice, 'p-tea', { rating: 5, text: 'Great' });
    await postReview(app, bob, 'p-tea', { rating: 4, text: 'Good' });
    await postReview(app, admin, 'p-tea', { rating: 4, text: 'Fine' });
    const res = await call<ReviewListBody>(app, 'GET', '/products/p-tea/reviews');
    expect(res.status).toBe(200);
    expect(res.body.reviews.map((r) => r.customer)).toEqual(['alice', 'bob', 'admin']);
    expect(res.body.averageRating).toBe(4.3);
  });

  it('answers an empty list and a null average when the product has no reviews', async () => {
    const res = await call<ReviewListBody>(createApp(), 'GET', '/products/p-tea/reviews');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reviews: [], averageRating: null });
  });

  it('answers 404 not_found for an unknown product on both routes', async () => {
    const app = createApp();
    await placeOrder(app, alice, 'p-tea', 1);
    const listed = await call<ErrorBody>(app, 'GET', '/products/p-nope/reviews');
    const posted = await postReview<ErrorBody>(app, alice, 'p-nope', { rating: 4, text: 'Hmm' });
    expect(listed.status).toBe(404);
    expect(listed.body.error.code).toBe('not_found');
    expect(posted.status).toBe(404);
    expect(posted.body.error.code).toBe('not_found');
  });
});
