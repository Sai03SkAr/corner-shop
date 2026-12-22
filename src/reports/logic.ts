import type { State } from '../shared/state.ts';

export interface SalesReport {
  orders: number;
  revenuePaise: number;
}

export function salesReport(state: State): SalesReport {
  const counted = state.orders.filter((order) => order.status === 'placed');
  return {
    orders: counted.length,
    revenuePaise: counted.reduce((sum, order) => sum + order.totalPaise, 0),
  };
}
