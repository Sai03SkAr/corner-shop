# corner-shop

A small online-shop HTTP API (products, cart, coupons, orders, refunds, accounts, admin sales report) built with Hono and TypeScript, with in-memory storage.

> **Demo target for Alibi.** This repository is a test target for [Alibi](https://github.com/Sai03SkAr/Night-Shift). Some of its pull requests contain **deliberately planted bugs**. They are declared here and revealed only after the audit. Do not use this code in production.

## Run

Requires Node 22.18 or newer (TypeScript runs directly through Node's type stripping).

```sh
npm ci
npm start        # listens on http://localhost:3000, or $PORT
npm run typecheck
npm test
npm run coverage # writes coverage/lcov.info
```

The HTTP contract is in [API.md](API.md); the security promises are in [SECURITY.md](SECURITY.md).

```sh
curl localhost:3000/products
curl -H 'Authorization: Bearer token-alice' localhost:3000/cart
```

## Layout

`src/<module>/routes.ts` holds HTTP handlers and `src/<module>/logic.ts` the rules, for `products`, `cart`, `pricing`, `coupons`, `stock`, `orders`, `refunds`, `accounts` and `reports`. `src/shared` has state, auth, validation and error handling. `src/app.ts` exports `createApp()`, which returns a fresh, freshly seeded app each call.
