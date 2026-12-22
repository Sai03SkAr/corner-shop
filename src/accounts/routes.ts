import { Hono } from 'hono';
import { authenticate } from '../shared/auth.ts';
import { readJsonObject, type AppEnv } from '../shared/http.ts';
import type { State } from '../shared/state.ts';
import { requirePincode, requireTrimmedText } from '../shared/validate.ts';
import { addAddress, describeAccount, listAddresses, removeAddress, renameAccount } from './logic.ts';

export const MIN_NAME_LENGTH = 1;
export const MAX_NAME_LENGTH = 60;
export const MIN_LABEL_LENGTH = 1;
export const MAX_LABEL_LENGTH = 20;
export const MIN_LINE_LENGTH = 1;
export const MAX_LINE_LENGTH = 100;
export const MIN_CITY_LENGTH = 1;
export const MAX_CITY_LENGTH = 50;

export function accountRoutes(state: State): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = authenticate(state);

  router.get('/account', auth, (c) => c.json(describeAccount(c.get('user'))));

  router.patch('/account', auth, async (c) => {
    const body = await readJsonObject(c);
    const name = requireTrimmedText(body, 'name', MIN_NAME_LENGTH, MAX_NAME_LENGTH);
    return c.json(describeAccount(renameAccount(state.users, c.get('user'), name)));
  });

  router.get('/account/addresses', auth, (c) => c.json({ addresses: listAddresses(state, c.get('user').id) }));

  router.post('/account/addresses', auth, async (c) => {
    const body = await readJsonObject(c);
    const label = requireTrimmedText(body, 'label', MIN_LABEL_LENGTH, MAX_LABEL_LENGTH);
    const line1 = requireTrimmedText(body, 'line1', MIN_LINE_LENGTH, MAX_LINE_LENGTH);
    const city = requireTrimmedText(body, 'city', MIN_CITY_LENGTH, MAX_CITY_LENGTH);
    const pincode = requirePincode(body, 'pincode');
    const address = addAddress(state, c.get('user').id, { label, line1, city, pincode });
    return c.json(address, 201);
  });

  router.delete('/account/addresses/:id', auth, (c) => {
    removeAddress(state, c.get('user').id, c.req.param('id'));
    return c.body(null, 204);
  });

  return router;
}
