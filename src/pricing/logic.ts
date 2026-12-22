import { discountFor, findCoupon, isExpired, type Clock } from '../coupons/logic.ts';
import type { Cart, OrderLine, Product } from '../shared/state.ts';

export interface Pricing {
  lines: OrderLine[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  coupon: string | null;
}

// Every amount is derived from server-side product prices; the client never supplies money.
export function priceCart(products: ReadonlyMap<string, Product>, cart: Cart, now: Clock): Pricing {
  const lines = cart.items.flatMap((item): OrderLine[] => {
    const product = products.get(item.productId);
    if (product === undefined) {
      return [];
    }
    return [
      {
        productId: product.id,
        name: product.name,
        quantity: item.quantity,
        unitPaise: product.pricePaise,
        linePaise: product.pricePaise * item.quantity,
      },
    ];
  });
  const subtotalPaise = lines.reduce((sum, line) => sum + line.linePaise, 0);
  const coupon = cart.coupon === null ? undefined : findCoupon(cart.coupon);
  // An expired coupon stays on the cart but gives no discount.
  const discountPaise = coupon === undefined || isExpired(coupon, now) ? 0 : discountFor(coupon, subtotalPaise);
  return {
    lines,
    subtotalPaise,
    discountPaise,
    totalPaise: subtotalPaise - discountPaise,
    coupon: coupon?.code ?? null,
  };
}
