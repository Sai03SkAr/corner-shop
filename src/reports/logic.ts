import type { Product, State } from '../shared/state.ts';

export interface SalesReport {
  orders: number;
  revenuePaise: number;
}

export interface SalesRange {
  from?: string | undefined;
  to?: string | undefined;
}

function isWithinRange(createdAt: string, range: SalesRange): boolean {
  // createdAt is an ISO timestamp in UTC, so its first ten characters are the UTC day (YYYY-MM-DD).
  const day = createdAt.slice(0, 10);
  return (range.from === undefined || day >= range.from) && (range.to === undefined || day <= range.to);
}

export function salesReport(state: State, range: SalesRange = {}): SalesReport {
  const counted = state.orders.filter((order) => order.status === 'placed' && isWithinRange(order.createdAt, range));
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
  if (a.stock !== b.stock) {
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

export interface TopProduct {
  productId: string;
  name: string;
  units: number;
}

export interface TopProductsReport {
  products: TopProduct[];
}

// Most units first; equal units are ordered by product id, A to Z.
function compareTopProducts(a: TopProduct, b: TopProduct): number {
  if (a.units !== b.units) {
    return b.units - a.units;
  }
  return a.productId < b.productId ? -1 : 1;
}

export function topProductsReport(state: State, limit: number): TopProductsReport {
  const totals = new Map<string, TopProduct>();
  const placedLines = state.orders.filter((order) => order.status === 'placed').flatMap((order) => order.lines);
  for (const line of placedLines) {
    const entry = totals.get(line.productId) ?? { productId: line.productId, name: line.name, units: 0 };
    entry.units += line.quantity;
    totals.set(line.productId, entry);
  }
  const products = [...totals.values()].sort(compareTopProducts).slice(0, limit);
  return { products };
}

export interface CategorySales {
  category: string;
  units: number;
  revenuePaise: number;
}

export interface CategorySalesReport {
  categories: CategorySales[];
}

// Category names are ordered A to Z.
function compareCategories(a: CategorySales, b: CategorySales): number {
  return a.category < b.category ? -1 : 1;
}

// Revenue is the sum of line totals before any coupon discount.
export function categorySalesReport(state: State): CategorySalesReport {
  const totals = new Map<string, CategorySales>();
  const placedLines = state.orders.filter((order) => order.status === 'placed').flatMap((order) => order.lines);
  for (const line of placedLines) {
    const product = state.products.get(line.productId);
    if (product === undefined) {
      continue;
    }
    const entry = totals.get(product.category) ?? { category: product.category, units: 0, revenuePaise: 0 };
    entry.units += line.quantity;
    entry.revenuePaise += line.linePaise;
    totals.set(product.category, entry);
  }
  const categories = [...totals.values()].sort(compareCategories);
  return { categories };
}
