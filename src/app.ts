import { Hono } from 'hono';
import { accountRoutes } from './accounts/routes.ts';
import { cancellationRoutes } from './cancellations/routes.ts';
import { cartRoutes } from './cart/routes.ts';
import { couponRoutes } from './coupons/routes.ts';
import { invoiceRoutes } from './invoices/routes.ts';
import { orderRoutes } from './orders/routes.ts';
import { productRoutes } from './products/routes.ts';
import { refundRoutes } from './refunds/routes.ts';
import { reportRoutes } from './reports/routes.ts';
import { reviewRoutes } from './reviews/routes.ts';
import { wishlistRoutes } from './wishlist/routes.ts';
import { handleError, handleNotFound } from './shared/errors.ts';
import type { AppEnv } from './shared/http.ts';
import { createState } from './shared/state.ts';

export interface AppOptions {
  now?: () => Date;
}

export function createApp(options: AppOptions = {}): Hono<AppEnv> {
  const state = createState(options.now ?? (() => new Date()));
  const app = new Hono<AppEnv>();

  app.route('/', productRoutes(state));
  app.route('/', cartRoutes(state));
  app.route('/', couponRoutes(state));
  app.route('/', orderRoutes(state));
  app.route('/', refundRoutes(state));
  app.route('/', cancellationRoutes(state));
  app.route('/', invoiceRoutes(state));
  app.route('/', accountRoutes(state));
  app.route('/', reportRoutes(state));
  app.route('/', wishlistRoutes(state));
  app.route('/', reviewRoutes(state));

  app.notFound(handleNotFound);
  app.onError(handleError);
  return app;
}
