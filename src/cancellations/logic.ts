import { ApiError } from '../shared/errors.ts';
import type { Order, State } from '../shared/state.ts';
import { restore } from '../stock/logic.ts';

const CANCEL_WINDOW_MS = 30 * 60 * 1000;

export function cancelOrder(state: State, order: Order): Order {
  if (order.status !== 'placed') {
    throw new ApiError(409, 'not_cancellable', 'Only placed orders can be cancelled');
  }
  const ageMs = state.now().getTime() - Date.parse(order.createdAt);
  if (ageMs > CANCEL_WINDOW_MS) {
    throw new ApiError(409, 'cancel_window_closed', 'The cancel window for this order has closed');
  }
  restore(state.products, order.lines);
  order.status = 'cancelled';
  return order;
}
