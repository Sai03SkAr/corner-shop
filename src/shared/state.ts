export type Role = 'customer' | 'admin';

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
  stock: number;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface Cart {
  items: CartItem[];
  coupon: string | null;
}

export interface OrderLine {
  productId: string;
  name: string;
  quantity: number;
  unitPaise: number;
  linePaise: number;
}

export type OrderStatus = 'placed' | 'refunded' | 'cancelled';

export interface Order {
  id: string;
  customer: string;
  status: OrderStatus;
  lines: OrderLine[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  createdAt: string;
  note: string | null;
}

export interface Address {
  id: string;
  label: string;
  line1: string;
  city: string;
  pincode: string;
}

export interface Review {
  productId: string;
  customer: string;
  rating: number;
  text: string;
}

export interface State {
  now: () => Date;
  users: Map<string, User>;
  tokens: Map<string, string>;
  products: Map<string, Product>;
  carts: Map<string, Cart>;
  orders: Order[];
  nextOrderNumber: number;
  addresses: Map<string, Address[]>;
  nextAddressNumber: number;
  wishlists: Map<string, string[]>;
  reviews: Review[];
}

const SEED_USERS: readonly User[] = [
  { id: 'alice', role: 'customer', name: 'Alice', email: 'alice@example.com' },
  { id: 'bob', role: 'customer', name: 'Bob', email: 'bob@example.com' },
  { id: 'admin', role: 'admin', name: 'Admin', email: 'admin@example.com' },
];

const SEED_TOKENS: readonly (readonly [string, string])[] = [
  ['token-alice', 'alice'],
  ['token-bob', 'bob'],
  ['token-admin', 'admin'],
];

const SEED_PRODUCTS: readonly Product[] = [
  { id: 'p-tea', name: 'Assam Tea', category: 'grocery', pricePaise: 25000, stock: 40 },
  { id: 'p-rice', name: 'Basmati Rice', category: 'grocery', pricePaise: 18000, stock: 25 },
  { id: 'p-soap', name: 'Neem Soap', category: 'home', pricePaise: 4500, stock: 100 },
  { id: 'p-lamp', name: 'Desk Lamp', category: 'home', pricePaise: 129900, stock: 5 },
  { id: 'p-book', name: 'Notebook', category: 'stationery', pricePaise: 9900, stock: 60 },
  { id: 'p-pen', name: 'Gel Pen', category: 'stationery', pricePaise: 2000, stock: 200 },
];

export function createState(now: () => Date): State {
  return {
    now,
    users: new Map(SEED_USERS.map((u): [string, User] => [u.id, { ...u }])),
    tokens: new Map(SEED_TOKENS),
    products: new Map(SEED_PRODUCTS.map((p): [string, Product] => [p.id, { ...p }])),
    carts: new Map(),
    orders: [],
    nextOrderNumber: 1,
    addresses: new Map(),
    nextAddressNumber: 1,
    wishlists: new Map(),
    reviews: [],
  };
}
