export type Clock = () => Date;

interface BaseCoupon {
  code: string;
  minSubtotalPaise: number;
  expiresAt?: Date;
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
  [
    'NEWYEAR25',
    {
      code: 'NEWYEAR25',
      kind: 'percent',
      percentOff: 25,
      minSubtotalPaise: 0,
      expiresAt: new Date('2027-01-05T23:59:59.999Z'),
    },
  ],
]);

export function findCoupon(code: string): Coupon | undefined {
  return COUPONS.get(code);
}

// A coupon with an expiry is valid up to and including that instant. The clock is read only for such coupons.
export function isExpired(coupon: Coupon, now: Clock): boolean {
  return coupon.expiresAt !== undefined && now().getTime() > coupon.expiresAt.getTime();
}

export function isCouponExpired(code: string | null, now: Clock): boolean {
  const coupon = code === null ? undefined : findCoupon(code);
  return coupon !== undefined && isExpired(coupon, now);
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
