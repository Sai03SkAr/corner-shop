import { ApiError, notFoundError } from '../shared/errors.ts';
import type { Product, State } from '../shared/state.ts';

export function listProducts(state: State): Product[] {
  return [...state.products.values()].map((p) => ({ ...p }));
}

export function listProductsInCategory(state: State, category: string): Product[] {
  return listProducts(state).filter((p) => p.category === category);
}

// Plain substring test on lower-cased text: no regular expression, so every character in the query is literal.
export function listProductsNamed(products: Product[], text: string): Product[] {
  const needle = text.toLowerCase();
  return products.filter((p) => p.name.toLowerCase().includes(needle));
}

export interface PriceRange {
  minPaise: number | undefined;
  maxPaise: number | undefined;
}

// Both ends are inclusive; an undefined bound is open on that side.
export function listProductsInPriceRange(products: Product[], range: PriceRange): Product[] {
  return products.filter(
    (p) => (range.minPaise === undefined || p.pricePaise >= range.minPaise) && (range.maxPaise === undefined || p.pricePaise <= range.maxPaise),
  );
}

export type PriceSort = 'price_asc' | 'price_desc';

// Array.prototype.sort is stable, so products with equal prices keep their input order in both directions.
export function sortByPrice(products: Product[], order: PriceSort): Product[] {
  const direction = order === 'price_asc' ? 1 : -1;
  return [...products].sort((a, b) => direction * (a.pricePaise - b.pricePaise));
}

export function findProduct(state: State, id: string): Product | undefined {
  const product = state.products.get(id);
  return product === undefined ? undefined : { ...product };
}

// Carts are priced from current product prices; placed orders copied their prices and keep them.
export function setProductPrice(state: State, id: string, pricePaise: number): Product {
  const product = state.products.get(id);
  if (product === undefined) {
    throw notFoundError('Product not found');
  }
  product.pricePaise = pricePaise;
  return { ...product };
}

const MAX_STOCK = 10_000;

// A restock that would pass MAX_STOCK is refused whole: the stock is left unchanged.
export function restockProduct(state: State, id: string, quantity: number): Product {
  const product = state.products.get(id);
  if (product === undefined) {
    throw notFoundError('Product not found');
  }
  if (product.stock + quantity > MAX_STOCK) {
    throw new ApiError(409, 'stock_limit', `Stock cannot exceed ${MAX_STOCK}`);
  }
  product.stock += quantity;
  return { ...product };
}
