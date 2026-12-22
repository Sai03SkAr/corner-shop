import { ApiError } from '../shared/errors.ts';
import type { Order, State } from '../shared/state.ts';
import { restore } from '../stock/logic.ts';

export function refundOrder(state: State, order: Order): Order {
  if (order.status !== 'placed') {
    throw new ApiError(409, 'already_refunded', 'Order has already been refunded');
  }
  restore(state.products, order.lines);
  order.status = 'refunded';
  return order;
}
