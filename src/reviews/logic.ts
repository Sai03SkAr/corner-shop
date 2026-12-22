import { ApiError, notFoundError } from '../shared/errors.ts';
import type { Review, State } from '../shared/state.ts';

export interface ReviewView {
  customer: string;
  rating: number;
  text: string;
}

export interface ReviewList {
  reviews: ReviewView[];
  averageRating: number | null;
}

function requireProduct(state: State, productId: string): void {
  if (!state.products.has(productId)) {
    throw notFoundError('Product not found');
  }
}

function toView(review: Review): ReviewView {
  return { customer: review.customer, rating: review.rating, text: review.text };
}

// Only a placed order counts: refunded and cancelled orders do not entitle a customer to review.
function hasPlacedOrderFor(state: State, customerId: string, productId: string): boolean {
  return state.orders.some(
    (order) => order.customer === customerId && order.status === 'placed' && order.lines.some((line) => line.productId === productId),
  );
}

function hasReviewed(state: State, customerId: string, productId: string): boolean {
  return state.reviews.some((review) => review.customer === customerId && review.productId === productId);
}

export function addReview(state: State, customerId: string, productId: string, rating: number, text: string): ReviewView {
  requireProduct(state, productId);
  if (!hasPlacedOrderFor(state, customerId, productId)) {
    throw new ApiError(403, 'not_purchased', 'Only customers with a placed order for this product can review it');
  }
  if (hasReviewed(state, customerId, productId)) {
    throw new ApiError(409, 'already_reviewed', 'You have already reviewed this product');
  }
  const review: Review = { productId, customer: customerId, rating, text };
  state.reviews.push(review);
  return toView(review);
}

// Rounded half up to one decimal place; sum * 10 / count keeps halfway cases exact before rounding.
function averageRating(reviews: Review[]): number | null {
  if (reviews.length === 0) {
    return null;
  }
  const sum = reviews.reduce((total, review) => total + review.rating, 0);
  return Math.round((sum * 10) / reviews.length) / 10;
}

// Reviews are stored in creation order, so filtering keeps oldest first.
export function listReviews(state: State, productId: string): ReviewList {
  requireProduct(state, productId);
  const reviews = state.reviews.filter((review) => review.productId === productId);
  return { reviews: reviews.map(toView), averageRating: averageRating(reviews) };
}
