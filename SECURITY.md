# Security promises

Standing promises this API makes. Each is covered by tests in `tests/`.

- **S1**: A customer can read or change only their own orders, cart and account; other customers' orders answer 404, never 403.
- **S2**: Prices, totals and discounts are never taken from the client; they are recomputed on the server from seeded product prices and coupons.
- **S3**: User text is never run as a query, path or code; it is only compared with known ids and codes, and unknown values give 404 or 422.
- **S4**: Admin routes refuse non-admins with 403 (and unauthenticated callers with 401).
- **S5**: Errors never reveal secrets, tokens or stack traces; unexpected failures return a fixed `internal_error` body.
- **S6**: Bad or huge input gets a 4xx (400, 413 or 422), never a crash or 5xx.
