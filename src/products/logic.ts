import type { Product, State } from '../shared/state.ts';

export function listProducts(state: State): Product[] {
  return [...state.products.values()].map((p) => ({ ...p }));
}

export function listProductsInCategory(state: State, category: string): Product[] {
  return listProducts(state).filter((p) => p.category === category);
}

export function findProduct(state: State, id: string): Product | undefined {
  const product = state.products.get(id);
  return product === undefined ? undefined : { ...product };
}
