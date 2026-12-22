import { ApiError } from '../shared/errors.ts';
import type { Order } from '../shared/state.ts';

// Prices include GST at 18%, so the taxable part is total * 100 / 118.
const GST_DIVISOR = 118;

export interface Invoice {
  invoiceNumber: string;
  orderId: string;
  totalPaise: number;
  taxablePaise: number;
  gstPaise: number;
}

// Integer form of round(total * 100 / 118) with halves rounding up: floor((200 * total + 118) / 236).
export function taxableOf(totalPaise: number): number {
  return Math.floor((totalPaise * 200 + GST_DIVISOR) / (2 * GST_DIVISOR));
}

export function invoiceNumberOf(order: Order): string {
  const year = new Date(order.createdAt).getUTCFullYear();
  const number = Number(order.id.replace(/^o-/, ''));
  return `INV-${year}-${String(number).padStart(6, '0')}`;
}

export function buildInvoice(order: Order): Invoice {
  if (order.status === 'refunded') {
    throw new ApiError(409, 'no_invoice', 'A refunded order has no invoice');
  }
  const taxablePaise = taxableOf(order.totalPaise);
  return {
    invoiceNumber: invoiceNumberOf(order),
    orderId: order.id,
    totalPaise: order.totalPaise,
    taxablePaise,
    gstPaise: order.totalPaise - taxablePaise,
  };
}
