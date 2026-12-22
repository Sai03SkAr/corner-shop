import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { call, type App, type ErrorBody } from './support.ts';

interface WishlistBody {
  productIds: string[];
}

const alice = 'token-alice';
const bob = 'token-bob';

function put<T = WishlistBody>(app: App, token: string, productId: string) {
  return call<T>(app, 'PUT', `/wishlist/${productId}`, { token });
}

describe('wishlist', () => {
  it('requires authentication', async () => {
    const res = await call<ErrorBody>(createApp(), 'GET', '/wishlist');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('starts empty', async () => {
    const res = await call<WishlistBody>(createApp(), 'GET', '/wishlist', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ productIds: [] });
  });

  it('saves a product and returns the list', async () => {
    const app = createApp();
    const res = await put(app, alice, 'p-tea');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ productIds: ['p-tea'] });
  });

  it('lists products in the order they were first saved', async () => {
    const app = createApp();
    await put(app, alice, 'p-pen');
    await put(app, alice, 'p-tea');
    await put(app, alice, 'p-lamp');
    const res = await call<WishlistBody>(app, 'GET', '/wishlist', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body.productIds).toEqual(['p-pen', 'p-tea', 'p-lamp']);
  });

  it('changes nothing when the same product is saved twice', async () => {
    const app = createApp();
    await put(app, alice, 'p-tea');
    await put(app, alice, 'p-pen');
    const res = await put(app, alice, 'p-tea');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ productIds: ['p-tea', 'p-pen'] });
  });

  it('removes a saved product and returns the remaining list', async () => {
    const app = createApp();
    await put(app, alice, 'p-tea');
    await put(app, alice, 'p-pen');
    const res = await call<WishlistBody>(app, 'DELETE', '/wishlist/p-tea', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ productIds: ['p-pen'] });
  });

  it('answers 200 with the unchanged list when removing a product that is not saved', async () => {
    const app = createApp();
    await put(app, alice, 'p-pen');
    const res = await call<WishlistBody>(app, 'DELETE', '/wishlist/p-tea', { token: alice });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ productIds: ['p-pen'] });
  });

  it('shows each user only their own wishlist', async () => {
    const app = createApp();
    await put(app, alice, 'p-tea');
    await put(app, bob, 'p-lamp');
    const aliceList = await call<WishlistBody>(app, 'GET', '/wishlist', { token: alice });
    const bobList = await call<WishlistBody>(app, 'GET', '/wishlist', { token: bob });
    expect(aliceList.body).toEqual({ productIds: ['p-tea'] });
    expect(bobList.body).toEqual({ productIds: ['p-lamp'] });
  });

  it('does not let one user remove another user’s saved product', async () => {
    const app = createApp();
    await put(app, alice, 'p-tea');
    await call(app, 'DELETE', '/wishlist/p-tea', { token: bob });
    const res = await call<WishlistBody>(app, 'GET', '/wishlist', { token: alice });
    expect(res.body).toEqual({ productIds: ['p-tea'] });
  });

  it('answers 404 product_not_found when saving an unknown product', async () => {
    const app = createApp();
    const res = await put<ErrorBody>(app, alice, 'p-nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('product_not_found');
    const list = await call<WishlistBody>(app, 'GET', '/wishlist', { token: alice });
    expect(list.body).toEqual({ productIds: [] });
  });

  it('requires authentication to save, remove or list', async () => {
    const app = createApp();
    const saved = await call<ErrorBody>(app, 'PUT', '/wishlist/p-tea');
    const removed = await call<ErrorBody>(app, 'DELETE', '/wishlist/p-tea');
    expect(saved.status).toBe(401);
    expect(removed.status).toBe(401);
  });
});
