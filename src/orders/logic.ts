import { addItem, canAddToLine, describeCart, getCart } from '../cart/logic.ts';
import { isCouponExpired } from '../coupons/logic.ts';
import { priceCart, type Pricing } from '../pricing/logic.ts';
import { ApiError, notFoundError } from '../shared/errors.ts';
import type { Order, State, User } from '../shared/state.ts';
import { canFulfil, reserve } from '../stock/logic.ts';

export function createOrder(state: State, customerId: string, note: string | null): Order {
  const cart = getCart(state, customerId);
  if (cart.items.length === 0) {
    throw new ApiError(409, 'empty_cart', 'Cart is empty');
  }
  if (isCouponExpired(cart.coupon, state.now)) {
    throw new ApiError(409, 'coupon_expired', 'The coupon on the cart has expired');
  }
  const priced = priceCart(state.products, cart, state.now);
  if (!canFulfil(state.products, priced.lines)) {
    throw new ApiError(409, 'out_of_stock', 'Not enough stock for this order');
  }
  reserve(state.products, priced.lines);
  const number = state.nextOrderNumber;
  state.nextOrderNumber = number + 1;
  const order: Order = {
    id: `o-${number}`,
    customer: customerId,
    status: 'placed',
    lines: priced.lines,
    subtotalPaise: priced.subtotalPaise,
    discountPaise: priced.discountPaise,
    totalPaise: priced.totalPaise,
    createdAt: state.now().toISOString(),
    note,
  };
  state.orders.push(order);
  state.carts.delete(customerId);
  return order;
}

export function listOrders(state: State, customerId: string): Order[] {
  return state.orders.filter((order) => order.customer === customerId);
}

export interface OrderPage {
  orders: Order[];
  total: number;
}

// `total` counts all the caller's orders; `limit` undefined means every order from `offset` on.
export function listOrderPage(state: State, customerId: string, limit: number | undefined, offset: number): OrderPage {
  const own = listOrders(state, customerId);
  const end = limit === undefined ? undefined : offset + limit;
  return { orders: own.slice(offset, end), total: own.length };
}

export interface ReorderResult {
  added: string[];
  skipped: string[];
  cart: Pricing;
}

// Only the customer who placed the order may reorder it; anyone else gets the same 404 as a missing order.
export function reorder(state: State, customerId: string, orderId: string): ReorderResult {
  const order = state.orders.find((candidate) => candidate.id === orderId);
  if (order === undefined || order.customer !== customerId) {
    throw notFoundError('Order not found');
  }
  const added: string[] = [];
  const skipped: string[] = [];
  for (const line of order.lines) {
    if (canAddToLine(state, customerId, line.productId, line.quantity)) {
      addItem(state, customerId, line.productId, line.quantity);
      added.push(line.productId);
    } else {
      skipped.push(line.productId);
    }
  }
  return { added, skipped, cart: describeCart(state, customerId) };
}

// Another customer's order is reported as missing so its existence never leaks.
export function findVisibleOrder(state: State, user: User, id: string): Order {
  const order = state.orders.find((candidate) => candidate.id === id);
  if (order === undefined || (order.customer !== user.id && user.role !== 'admin')) {
    throw notFoundError('Order not found');
  }
  return order;
}
