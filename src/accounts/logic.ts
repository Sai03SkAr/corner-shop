import type { User } from '../shared/state.ts';

export function describeAccount(user: User): Pick<User, 'id' | 'role' | 'name' | 'email'> {
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}

export function renameAccount(users: Map<string, User>, user: User, name: string): User {
  const renamed = { ...user, name };
  users.set(user.id, renamed);
  return renamed;
}
