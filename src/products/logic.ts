import type { Product, State } from '../shared/state.ts';

export function listProducts(state: State): Product[] {
  return [...state.products.values()].map((p) => ({ ...p }));
}

export function findProduct(state: State, id: string): Product | undefined {
  const product = state.products.get(id);
  return product === undefined ? undefined : { ...product };
}
