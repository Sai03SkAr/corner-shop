import type { OrderLine, Product } from '../shared/state.ts';

export function canFulfil(products: ReadonlyMap<string, Product>, lines: readonly OrderLine[]): boolean {
  return lines.every((line) => (products.get(line.productId)?.stock ?? 0) >= line.quantity);
}

export function reserve(products: ReadonlyMap<string, Product>, lines: readonly OrderLine[]): void {
  adjust(products, lines, -1);
}

export function restore(products: ReadonlyMap<string, Product>, lines: readonly OrderLine[]): void {
  adjust(products, lines, 1);
}

function adjust(products: ReadonlyMap<string, Product>, lines: readonly OrderLine[], direction: 1 | -1): void {
  for (const line of lines) {
    const product = products.get(line.productId);
    if (product !== undefined) {
      product.stock += direction * line.quantity;
    }
  }
}
