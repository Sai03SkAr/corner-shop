import type { Product, State } from '../shared/state.ts';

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

export interface LowStockProduct {
  id: string;
  name: string;
  stock: number;
}

export interface LowStockReport {
  threshold: number;
  products: LowStockProduct[];
}

function compareLowStock(a: Product, b: Product): number {
  if (a.stock === b.stock) {
    return a.stock - b.stock;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}

export function lowStockReport(state: State, threshold: number): LowStockReport {
  const products = [...state.products.values()]
    .filter((product) => product.stock <= threshold)
    .sort(compareLowStock)
    .map((product) => ({ id: product.id, name: product.name, stock: product.stock }));
  return { threshold, products };
}
