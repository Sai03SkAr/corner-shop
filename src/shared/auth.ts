import { createMiddleware } from 'hono/factory';
import { ApiError } from './errors.ts';
import type { AppEnv } from './http.ts';
import type { State, User } from './state.ts';

function userFromHeader(state: State, header: string | undefined): User | undefined {
  if (header === undefined) {
    return undefined;
  }
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== 'bearer') {
    return undefined;
  }
  const userId = state.tokens.get(parts[1] ?? '');
  return userId === undefined ? undefined : state.users.get(userId);
}

export function authenticate(state: State) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = userFromHeader(state, c.req.header('Authorization'));
    if (user === undefined) {
      throw new ApiError(401, 'unauthenticated', 'Missing or invalid bearer token');
    }
    c.set('user', user);
    await next();
  });
}

export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get('user').role !== 'admin') {
    throw new ApiError(403, 'forbidden', 'Admin role required');
  }
  await next();
});
