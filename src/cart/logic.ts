import { priceCart, type Pricing } from '../pricing/logic.ts';
import { ApiError } from '../shared/errors.ts';
import type { Cart, State } from '../shared/state.ts';

export function getCart(state: State, userId: string): Cart {
  let cart = state.carts.get(userId);
  if (cart === undefined) {
    cart = { items: [], coupon: null };
    state.carts.set(userId, cart);
  }
  return cart;
}

export function describeCart(state: State, userId: string): Pricing {
  return priceCart(state.products, getCart(state, userId), state.now);
}

export function addItem(state: State, userId: string, productId: string, quantity: number): void {
  const product = state.products.get(productId);
  if (product === undefined) {
    throw new ApiError(404, 'product_not_found', 'Product not found');
  }
  const cart = getCart(state, userId);
  const existing = cart.items.find((item) => item.productId === productId);
  const wanted = (existing?.quantity ?? 0) + quantity;
  if (wanted > product.stock) {
    throw new ApiError(409, 'out_of_stock', 'Not enough stock for this quantity');
  }
  if (existing === undefined) {
    cart.items.push({ productId, quantity });
  } else {
    existing.quantity = wanted;
  }
}

export function removeItem(state: State, userId: string, productId: string): void {
  const cart = getCart(state, userId);
  const index = cart.items.findIndex((item) => item.productId === productId);
  if (index === -1) {
    throw new ApiError(404, 'not_found', 'Item is not in the cart');
  }
  cart.items.splice(index, 1);
}

export function clearCart(state: State, userId: string): void {
  const cart = getCart(state, userId);
  cart.items.splice(0);
  cart.coupon = null;
}

export function setQuantity(state: State, userId: string, productId: string, quantity: number): void {
  const cart = getCart(state, userId);
  const item = cart.items.find((line) => line.productId === productId);
  if (item === undefined) {
    throw new ApiError(404, 'not_found', 'Item is not in the cart');
  }
  if (quantity === 0) {
    cart.items.splice(cart.items.indexOf(item), 1);
    return;
  }
  const stock = state.products.get(productId)?.stock ?? 0;
  if (quantity > stock) {
    throw new ApiError(409, 'out_of_stock', 'Not enough stock for this quantity');
  }
  item.quantity = quantity;
}
