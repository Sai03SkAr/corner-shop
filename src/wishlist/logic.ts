import { ApiError } from '../shared/errors.ts';
import type { State } from '../shared/state.ts';

export function listWishlist(state: State, userId: string): string[] {
  return state.wishlists.get(userId) ?? [];
}

export function saveToWishlist(state: State, userId: string, productId: string): string[] {
  if (!state.products.has(productId)) {
    throw new ApiError(404, 'product_not_found', 'Product not found');
  }
  const saved = listWishlist(state, userId);
  if (saved.includes(productId)) {
    return saved;
  }
  const updated = [...saved, productId];
  state.wishlists.set(userId, updated);
  return updated;
}

export function removeFromWishlist(state: State, userId: string, productId: string): string[] {
  const remaining = listWishlist(state, userId).filter((id) => id !== productId);
  state.wishlists.set(userId, remaining);
  return remaining;
}
