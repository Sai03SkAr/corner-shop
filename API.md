# corner-shop HTTP API

A small online-shop API. All state is in memory; every process start (and every `createApp()` call) begins from the same seed data.

## Conventions

- Requests with a body use JSON (`Content-Type: application/json`). The body must be a JSON **object**; unknown fields are ignored.
- Responses are JSON. Success status is `200` unless stated otherwise.
- Money is always an integer number of paise, in fields ending `Paise`. The server computes all prices, totals and discounts; any money field sent by a client is ignored.
- Timestamps are ISO 8601 UTC strings (`2026-01-02T03:04:05.000Z`).
- Request bodies larger than 10 000 characters are refused with `413 payload_too_large`.
- Money fields sent by a client are ignored, except `pricePaise` on the admin price route `PATCH /admin/products/:id/price`.

### Errors

Every error has this shape, with `code` in snake_case:

```json
{ "error": { "code": "not_found", "message": "Order not found" } }
```

The `message` is human text and may change; tests should rely on the status and `code`.

| Status | Code | When |
| --- | --- | --- |
| 400 | `bad_json` | Body is not parseable JSON |
| 401 | `unauthenticated` | Missing, malformed or unknown bearer token |
| 403 | `forbidden` | Authenticated but the role is not allowed |
| 403 | `not_purchased` | `POST /products/:id/reviews` by a customer with no `placed` order containing that product |
| 404 | `not_found` | Unknown route or resource, or a resource owned by another customer |
| 404 | `product_not_found` | `POST /cart/items` or `PUT /wishlist/:productId` names an unknown product |
| 404 | `coupon_not_found` | `POST /cart/coupon` names an unknown coupon |
| 409 | `coupon_minimum` | `POST /cart/coupon` names a coupon whose minimum subtotal the cart does not reach |
| 409 | `coupon_expired` | `POST /cart/coupon` names a coupon past its expiry, or `POST /orders` has an expired coupon on the cart |
| 409 | `no_coupon` | `DELETE /cart/coupon` when the caller's cart has no coupon |
| 409 | `out_of_stock` | Requested quantity exceeds stock |
| 409 | `stock_limit` | `POST /admin/products/:id/restock` would take stock above 10000 |
| 409 | `empty_cart` | `POST /orders` with an empty cart |
| 409 | `already_refunded` | Refunding an order that is already `refunded` |
| 409 | `not_cancellable` | Cancelling an order that is not `placed` (whatever its age), or refunding a `cancelled` order |
| 409 | `no_invoice` | `GET /orders/:id/invoice` for a `refunded` order |
| 409 | `cancel_window_closed` | Cancelling a `placed` order more than 30 minutes after its `createdAt` |
| 409 | `address_limit` | `POST /account/addresses` when the caller already has 5 addresses |
| 409 | `already_reviewed` | `POST /products/:id/reviews` by a customer who already reviewed that product |
| 413 | `payload_too_large` | Body over 10 000 characters |
| 422 | `invalid_input` | Body is not an object, or a field fails its rule |
| 500 | `internal_error` | Unexpected failure; the message never carries details |

Order of checks: authentication (401), then role (403), then body parsing (413, 400, 422), then resource lookup and business rules (404, 409).

## Authentication

Send `Authorization: Bearer <token>`. The scheme name is case-insensitive; exactly one space separates it from the token.

| Token | User id | Role |
| --- | --- | --- |
| `token-alice` | `alice` | customer |
| `token-bob` | `bob` | customer |
| `token-admin` | `admin` | admin |

A customer can only see or change their own cart and orders. Another customer's order answers `404 not_found`, exactly like a missing one. Admins may read and refund any order.

## Seed data

Products (in this listing order):

| id | name | category | pricePaise | stock |
| --- | --- | --- | --- | --- |
| `p-tea` | Assam Tea | grocery | 25000 | 40 |
| `p-rice` | Basmati Rice | grocery | 18000 | 25 |
| `p-soap` | Neem Soap | home | 4500 | 100 |
| `p-lamp` | Desk Lamp | home | 129900 | 5 |
| `p-book` | Notebook | stationery | 9900 | 60 |
| `p-pen` | Gel Pen | stationery | 2000 | 200 |

Users: `alice` (Alice, alice@example.com, customer), `bob` (Bob, bob@example.com, customer), `admin` (Admin, admin@example.com, admin).

Coupons (codes are case-sensitive):

- `WELCOME10`: 10% off the subtotal, rounded down to a whole paise. No minimum.
- `FLAT200`: 20000 paise off. Needs a subtotal of at least 100000 paise; exactly 100000 qualifies.

Carts start empty. The first order id is `o-1`.

## Objects

**Product**: `{ id, name, category, pricePaise, stock }`.

**Cart**: `{ lines, subtotalPaise, discountPaise, totalPaise, coupon }` where each line is `{ productId, name, quantity, unitPaise, linePaise }` in the order the products were first added, and `coupon` is the applied code or `null`. `linePaise = unitPaise * quantity`, `subtotalPaise` is the sum of lines, `totalPaise = subtotalPaise - discountPaise`.

**Order**: `{ id, customer, status, lines, subtotalPaise, discountPaise, totalPaise, createdAt, note }`. `note` is the trimmed delivery note or `null`. `status` is `placed`, `refunded` or `cancelled`. `customer` is the user id. Lines are the same shape as cart lines.

**Address**: `{ id, label, line1, city, pincode }`. Addresses belong to one customer and are never shown to anyone else.

## Routes

### GET /products

Public. `200 { "products": [Product, ...] }` in seed order, with current stock.

Optional query `category`, e.g. `GET /products?category=home`:

- Returns only products whose `category` is exactly the given value (case-sensitive), in seed order.
- A category no product has: `200` with an empty `products` list.
- Empty value (`?category=`): `422 invalid_input`.
- Without the parameter the response is unchanged.

Optional query `sort`, e.g. `GET /products?sort=price_asc`:

- `price_asc`: cheapest first by `pricePaise`. `price_desc`: most expensive first.
- Products with the same price keep their seed order in both directions.
- Any other value (including empty): `422 invalid_input`.
- Combines with `category`, `q` and the price range: the filters are applied first, then the sort.
- Without the parameter the order is unchanged.

Optional query `q`, e.g. `GET /products?q=tea`:

- Returns only products whose `name` contains the text, ignoring upper and lower case, in seed order.
- The text is trimmed first, then must be 1 to 50 characters. Otherwise `422 invalid_input`.
- The text is matched literally: `.` and `*` have no special meaning.
- Combines with `category` and `sort`: a product must match every filter given.
- No match: `200` with an empty `products` list.
- Without the parameter the response is unchanged.

Optional queries `minPaise` and `maxPaise`, e.g. `GET /products?minPaise=4500&maxPaise=9900`:

- Return only products whose `pricePaise` is between the two, including both ends. Either may be used alone.
- Each is a whole number of 0 or more written in digits only. Otherwise `422 invalid_input`.
- `minPaise` above `maxPaise` gives `422 invalid_input`. Equal values are allowed.
- Combines with `category`, `q` and `sort`: a product must match every filter given.
- No match: `200` with an empty `products` list.
- Without these parameters the response is unchanged.

### GET /products/:id

Public. `200 Product`. Unknown id: `404 not_found`.

### GET /products/:id/reviews

Public. `200 { "reviews": [Review, ...], "averageRating": number | null }`.

- Each review is `{ "customer", "rating", "text" }`, where `customer` is the user id. Reviews are listed oldest first.
- `averageRating` is the mean of the ratings, rounded to one decimal place (halves round up). It is `null` when there are no reviews.
- Unknown product: `404 not_found`.

### POST /products/:id/reviews

Auth: any user. Body `{ "rating": integer, "text": string }`. Answers `201 { "customer", "rating", "text" }` with the saved review.

- `rating`: integer from 1 to 5 inclusive. Decimals, strings and `null` are rejected.
- `text`: trimmed first, then 1 to 500 characters.
- Either field failing its rule: `422 invalid_input`, nothing saved.
- Only a customer with a `placed` order containing this product may review it; otherwise `403 not_purchased`. Refunded and cancelled orders do not count.
- One review per customer per product: a second answers `409 already_reviewed`.
- Unknown product: `404 not_found`. The body is checked first, so an invalid body on an unknown product gives `422`.

### PATCH /admin/products/:id/price

Auth: admin only (customers get `403 forbidden`; no token gives `401 unauthenticated`). Body `{ "pricePaise": integer }` sets the product's price and answers `200 Product` with the new price.

- `pricePaise`: integer from 1 to 10000000 inclusive, otherwise `422 invalid_input`. Strings, decimals, `null` and a missing field are rejected.
- Unknown product: `404 not_found`. The body is checked first, so an invalid body on an unknown product gives `422`.
- Carts show the new price straight away, since carts are priced from current product prices.
- Orders already placed keep the price they were placed at.

### POST /admin/products/:id/restock

Auth: admin only (customers get `403 forbidden`; no token gives `401 unauthenticated`). Body `{ "quantity": integer }` adds the quantity to the product's stock and answers `200 Product` with the new stock.

- `quantity`: integer from 1 to 1000 inclusive, otherwise `422 invalid_input` and the stock is unchanged. Strings, decimals, `null` and a missing field are rejected.
- Stock may never exceed 10000. A restock that would pass it: `409 stock_limit` and the stock is unchanged. Exactly 10000 is allowed.
- Unknown product: `404 not_found`. The body is checked first, so an invalid body on an unknown product gives `422`.

### GET /cart

Auth: any user. `200 Cart`.

### DELETE /cart

Auth: any user. Empties the caller's cart in one call: every line and the coupon are removed. `200 Cart` with `lines` empty, all amounts `0` and `coupon` `null`. Calling it on an empty cart also returns `200`.

It changes only the caller's cart and never changes product stock.

### POST /cart/items

Auth: any user. Body `{ "productId": string, "quantity": integer }`.

- `productId`: string, 1 to 64 characters, otherwise `422 invalid_input`.
- `quantity`: integer from 1 to 50 inclusive, otherwise `422 invalid_input`. Decimals such as `1.5`, strings and `null` are rejected.
- Unknown product: `404 product_not_found`.
- Quantity is added to an existing line for the same product. If the resulting line quantity would exceed the product's stock: `409 out_of_stock` and the cart is unchanged. Exactly the stock is allowed.
- Success: `200 Cart`.

Adding to a cart never changes product stock.

### DELETE /cart/items/:productId

Auth: any user. Removes the line. `200 Cart`. If the product is not in the cart: `404 not_found`.

### PATCH /cart/items/:productId

Auth: any user. Body `{ "quantity": integer }`. Sets the line to exactly `quantity`, rather than adding to it.

- `quantity`: integer from 0 to 50 inclusive, otherwise `422 invalid_input`. `0` removes the line.
- Product not in the cart: `404 not_found`, even when the product exists in the shop.
- Quantity above the product's stock: `409 out_of_stock` and the cart is unchanged. Exactly the stock is allowed.
- Success: `200 Cart`.

### POST /cart/coupon

Auth: any user. Body `{ "code": string }` (1 to 64 characters, else `422 invalid_input`). Unknown code: `404 coupon_not_found`. Subtotal below the coupon's minimum: `409 coupon_minimum`, and any coupon already on the cart stays in place. Expired coupon: `409 coupon_expired`, likewise leaving the cart's coupon in place. Success: `200 Cart` with `coupon` set. Applying a coupon replaces any earlier one. The coupon stays on the cart while items change, and the discount is recomputed from the current subtotal:

- `WELCOME10`: `discountPaise = floor(subtotalPaise * 10 / 100)`.
- `FLAT200`: `discountPaise = 20000` while `subtotalPaise >= 100000`, otherwise `0`. If the cart drops below the minimum the coupon stays on the cart with `discountPaise` 0, and the discount returns when the cart rises again.
- `NEWYEAR25`: `discountPaise = floor(subtotalPaise * 25 / 100)`. Valid up to and including `2027-01-05T23:59:59.999Z`; applying it later gives `409 coupon_expired`. If it expires while on the cart, `GET /cart` still shows the coupon but `discountPaise` is `0`.

It may be applied to an empty cart only if the coupon has no minimum.

### DELETE /cart/coupon

Auth: any user. Removes the coupon from the caller's cart. `200 Cart` with `coupon` `null` and `discountPaise` `0`. Cart lines are not touched, and a coupon can be applied again afterwards. With no coupon on the cart: `409 no_coupon`.

It changes only the caller's cart.

### POST /orders

Auth: any user. Body is optional: `{ "note": string }`. Builds an order from the caller's cart using current server prices and the applied coupon.

- `note`: trimmed and stored on the order. Absent, blank after trimming, or no body at all stores `null`. Longer than 200 characters after trimming, or not a string (including `null`): `422 invalid_input`, nothing is created and the cart is kept. Exactly 200 characters is allowed.
- Empty cart: `409 empty_cart`.
- Expired coupon on the cart: `409 coupon_expired`; nothing changes, no order is created and the cart is kept.
- If any line exceeds current stock: `409 out_of_stock`; nothing changes and the cart is kept.
- Success: `201 Order` with `status: "placed"`. Stock is reduced by each line's quantity, and the cart (including its coupon) is emptied.

Order ids are `o-1`, `o-2`, ... across all customers, in creation order.

### GET /orders

Auth: any user. `200 { "orders": [Order, ...], "total": integer }` containing only the caller's orders (admins included), oldest first. `total` is the number of all the caller's orders, not the number on the page, and is included with or without paging.

Optional paging queries, e.g. `GET /orders?limit=10&offset=20`:

- `limit`: integer from 1 to 50 inclusive. Without it, every order from `offset` on is returned.
- `offset`: integer of 0 or more. Without it, the offset is 0.
- Any other value (empty, negative, decimal, non-numeric, or a `limit` outside 1 to 50): `422 invalid_input`.
- An offset past the end gives `200` with an empty `orders` list and the correct `total`.

### GET /orders/:id

Auth: any user. The caller's own order, or any order for an admin: `200 Order`. Otherwise (unknown id, or another customer's order): `404 not_found`.

### GET /orders/:id/invoice

Auth: any user, with the same visibility as `GET /orders/:id` (own order, or admin for any). `200`:

`{ "invoiceNumber": string, "orderId": string, "totalPaise": integer, "taxablePaise": integer, "gstPaise": integer }`

- Prices include 18% GST. `taxablePaise` is `totalPaise * 100 / 118` rounded to the nearest paise (half rounds up), and `gstPaise` is `totalPaise - taxablePaise`.
- `invoiceNumber` is `INV-<year>-<number>`: the UTC year of the order's `createdAt`, and the order number padded to 6 digits. Order `o-7` from 2026 is `INV-2026-000007`.
- A `refunded` order: `409 no_invoice`.
- Invisible or unknown order: `404 not_found`.

### POST /orders/:id/refund

Auth: any user, with the same visibility as `GET /orders/:id` (own order, or admin for any). Fully refunds a `placed` order: stock is restored for every line, `status` becomes `refunded`, and the response is `200 Order`. An order that is already `refunded`: `409 already_refunded` (stock is not restored again). A `cancelled` order: `409 not_cancellable`. Invisible or unknown order: `404 not_found`.

### POST /orders/:id/cancel

Auth: any user, with the same visibility as `GET /orders/:id` (own order, or admin for any). Cancels a `placed` order up to and including 30 minutes after its `createdAt`: stock is restored for every line, `status` becomes `cancelled`, and the response is `200 Order`.

- Later than 30 minutes after `createdAt`: `409 cancel_window_closed`, nothing changes.
- An order that is not `placed` (already `cancelled` or `refunded`), whatever its age: `409 not_cancellable`, nothing changes.
- Invisible or unknown order: `404 not_found`.

A cancelled order cannot be refunded: `POST /orders/:id/refund` answers `409 not_cancellable`.

### POST /orders/:id/reorder

Auth: any user. Adds the lines of one of the caller's own past orders to the caller's cart. Body not read. `200 { "added": [productId, ...], "skipped": [productId, ...], "cart": Cart }`.

- Each line is added with its order quantity. A quantity is added to a line already in the cart, as `POST /cart/items` does.
- A line is skipped whole when the resulting cart line would be above the product's current stock or above 50. The other lines are still added.
- `added` and `skipped` follow the order's line order. Current prices are used, not the prices the order was placed at.
- A product no longer in the shop is skipped.
- Only the customer who placed the order may reorder it. Anyone else, admins included, or an unknown id: `404 not_found`, and the cart is unchanged.

### GET /account

Auth: any user. `200 { id, role, name, email }`.

### PATCH /account

Auth: any user. Body `{ "name": "..." }` changes the caller's own display name and answers `200` with the account, `{ id, role, name, email }`.

- The name is trimmed first, then must be 1 to 60 characters. Otherwise `422 invalid_input`, nothing changes.
- Only `name` is read: `id`, `role` and `email` in the body are ignored.
- Afterwards `GET /account` shows the new name; other users are unaffected.
- No token gives `401 unauthenticated`.

### GET /account/addresses

Auth: any user. `200 { "addresses": [Address, ...] }` containing only the caller's addresses, oldest first. A user with none gets an empty list.

### POST /account/addresses

Auth: any user. Body `{ "label", "line1", "city", "pincode" }`.

- `label`: 1 to 20 characters after trimming. `line1`: 1 to 100. `city`: 1 to 50. The trimmed values are saved.
- `pincode`: a string of exactly 6 digits that does not start with 0. It is not trimmed.
- Any field that fails its rule: `422 invalid_input`, nothing saved.
- A user can have at most 5 addresses. A sixth: `409 address_limit`, nothing saved. The field checks run first, so an invalid body on a full list gives `422`.
- Success: `201 Address`. Ids are `a-1`, `a-2`, ... across all users, in creation order.

### DELETE /account/addresses/:id

Auth: any user. Removes the caller's own address: `204` with no body. An unknown id, or another user's address: `404 not_found`, nothing changes. Ids are never reused, and a deleted address frees a slot toward the limit.

### GET /admin/reports/sales

Auth: admin only (customers get `403 forbidden`). `200 { "orders": integer, "revenuePaise": integer }`, counting orders whose status is `placed` (refunded and cancelled orders are left out) and summing their `totalPaise`.

- Optional query `from` and `to`, e.g. `GET /admin/reports/sales?from=2026-01-01&to=2026-01-31`: each is a date in the form `YYYY-MM-DD` that must be a real calendar date (`2026-02-30` and `2026-1-5` are not). Only orders created on those UTC days are counted, and both the `from` day and the `to` day are included in full. Either may be used alone. Without them every day is counted.
- An invalid date, or `from` later than `to` (the same day is allowed): `422 invalid_input`. The role check runs first, so a customer gets `403` whatever the query.

### GET /admin/reports/low-stock

Auth: admin only (customers get `403 forbidden`; no token gives `401 unauthenticated`). `200 { "threshold": integer, "products": [{ "id", "name", "stock" }, ...] }`, listing products whose `stock` is less than or equal to the threshold.

- Optional query `threshold`, e.g. `GET /admin/reports/low-stock?threshold=20`: an integer from 0 to 1000 inclusive. Without it the threshold is `10`. Any other value (empty, negative, decimal, non-numeric, above 1000): `422 invalid_input`. The role check runs first, so a customer gets `403` whatever the query.
- Products are ordered by stock, lowest first; equal stock is ordered by product id, A to Z.

### GET /admin/reports/top-products

Auth: admin only (customers get `403 forbidden`; no token gives `401 unauthenticated`). `200 { "products": [{ "productId", "name", "units" }, ...] }`, most units sold first.

- Units are summed over the lines of orders whose status is `placed`. Refunded and cancelled orders do not count.
- Equal units are ordered by product id, A to Z. Products with no units sold are left out.
- Optional query `limit`, e.g. `GET /admin/reports/top-products?limit=5`: an integer from 1 to 20 inclusive. Without it the limit is `3`. Any other value (empty, zero, negative, decimal, non-numeric, above 20): `422 invalid_input`. The role check runs first, so a customer gets `403` whatever the query.

### GET /admin/reports/categories

Auth: admin only (customers get `403 forbidden`; no token gives `401 unauthenticated`). `200 { "categories": [{ "category", "units", "revenuePaise" }, ...] }`, ordered by category name, A to Z.

- Only orders whose status is `placed` count. Refunded and cancelled orders are left out.
- `units` is the sum of line quantities and `revenuePaise` is the sum of `linePaise` for the category's lines, before any coupon discount.
- Categories with no sales are left out.

### GET /wishlist

Auth: any user. `200 { "productIds": [string, ...] }` containing only the caller's saved product ids, in the order they were first saved. A user with none gets an empty list.

### PUT /wishlist/:productId

Auth: any user. Saves the product to the caller's wishlist and answers `200 { "productIds": [...] }` with the updated list.

- Saving a product that is already saved changes nothing and still answers `200`.
- Unknown product: `404 product_not_found`, nothing changes.
- No body is read.

### DELETE /wishlist/:productId

Auth: any user. Removes the product from the caller's wishlist and answers `200 { "productIds": [...] }` with the remaining list.

- A product that is not saved (including an unknown product id) answers `200` with the unchanged list.

## Unknown routes

Any other path or method combination answers `404 not_found` in the standard error shape.
