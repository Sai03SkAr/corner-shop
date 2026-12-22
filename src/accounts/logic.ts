import { ApiError, notFoundError } from '../shared/errors.ts';
import type { Address, State, User } from '../shared/state.ts';

export const MAX_ADDRESSES_PER_USER = 5;

export function describeAccount(user: User): Pick<User, 'id' | 'role' | 'name' | 'email'> {
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}

export function renameAccount(users: Map<string, User>, user: User, name: string): User {
  const renamed = { ...user, name };
  users.set(user.id, renamed);
  return renamed;
}

export function listAddresses(state: State, userId: string): Address[] {
  return state.addresses.get(userId) ?? [];
}

export function addAddress(state: State, userId: string, fields: Omit<Address, 'id'>): Address {
  const saved = listAddresses(state, userId);
  if (saved.length >= MAX_ADDRESSES_PER_USER) {
    throw new ApiError(409, 'address_limit', `You can save at most ${MAX_ADDRESSES_PER_USER} addresses`);
  }
  const number = state.nextAddressNumber;
  state.nextAddressNumber = number + 1;
  const address: Address = { id: `a-${number}`, ...fields };
  state.addresses.set(userId, [...saved, address]);
  return address;
}

export function removeAddress(state: State, userId: string, addressId: string): void {
  const saved = listAddresses(state, userId);
  const remaining = saved.filter((address) => address.id !== addressId);
  if (remaining.length === saved.length) {
    throw notFoundError('Address not found');
  }
  state.addresses.set(userId, remaining);
}
