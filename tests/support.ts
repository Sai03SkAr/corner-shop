import { createApp } from '../src/app.ts';

export type App = ReturnType<typeof createApp>;

export interface ApiResponse<T = unknown> {
  status: number;
  body: T;
}

export interface RequestOptions {
  token?: string;
  body?: unknown;
  rawBody?: string;
}

export interface ErrorBody {
  error: { code: string; message: string };
}

export interface OrderBody {
  id: string;
  customer: string;
  status: string;
  lines: { productId: string; name: string; quantity: number; unitPaise: number; linePaise: number }[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  createdAt: string;
  note: string | null;
}

export interface CartBody {
  lines: { productId: string; name: string; quantity: number; unitPaise: number; linePaise: number }[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  coupon: string | null;
}

export async function call<T = ErrorBody>(
  app: App,
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  let body: string | undefined;
  if (options.rawBody !== undefined) {
    body = options.rawBody;
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await app.request(path, { method, headers, body });
  const text = await response.text();
  return { status: response.status, body: (text === '' ? null : JSON.parse(text)) as T };
}

export async function addToCart(app: App, token: string, productId: string, quantity: number): Promise<void> {
  const res = await call(app, 'POST', '/cart/items', { token, body: { productId, quantity } });
  if (res.status !== 200) {
    throw new Error(`addToCart failed with ${res.status}`);
  }
}

export async function placeOrder(app: App, token: string, productId: string, quantity: number): Promise<string> {
  await addToCart(app, token, productId, quantity);
  const res = await call<{ id: string }>(app, 'POST', '/orders', { token });
  return res.body.id;
}
