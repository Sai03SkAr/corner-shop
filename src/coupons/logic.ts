interface BaseCoupon {
  code: string;
  minSubtotalPaise: number;
}

export interface PercentCoupon extends BaseCoupon {
  kind: 'percent';
  percentOff: number;
}

export interface FixedCoupon extends BaseCoupon {
  kind: 'fixed';
  amountPaise: number;
}

export type Coupon = PercentCoupon | FixedCoupon;

const COUPONS: ReadonlyMap<string, Coupon> = new Map<string, Coupon>([
  ['WELCOME10', { code: 'WELCOME10', kind: 'percent', percentOff: 10, minSubtotalPaise: 0 }],
  ['FLAT200', { code: 'FLAT200', kind: 'fixed', amountPaise: 20000, minSubtotalPaise: 100000 }],
]);

export function findCoupon(code: string): Coupon | undefined {
  return COUPONS.get(code);
}

// A subtotal equal to the minimum qualifies.
export function meetsMinimum(coupon: Coupon, subtotalPaise: number): boolean {
  return subtotalPaise >= coupon.minSubtotalPaise;
}

// Integer maths keeps the result a whole paise, rounded down.
export function discountFor(coupon: Coupon, subtotalPaise: number): number {
  if (!meetsMinimum(coupon, subtotalPaise)) {
    return 0;
  }
  if (coupon.kind === 'fixed') {
    return coupon.amountPaise;
  }
  return Math.floor((subtotalPaise * coupon.percentOff) / 100);
}
