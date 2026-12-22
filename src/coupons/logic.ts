export interface Coupon {
  code: string;
  percentOff: number;
}

const COUPONS: ReadonlyMap<string, Coupon> = new Map([['WELCOME10', { code: 'WELCOME10', percentOff: 10 }]]);

export function findCoupon(code: string): Coupon | undefined {
  return COUPONS.get(code);
}

// Integer maths keeps the result a whole paise, rounded down.
export function discountFor(coupon: Coupon, subtotalPaise: number): number {
  return Math.floor((subtotalPaise * coupon.percentOff) / 100);
}
