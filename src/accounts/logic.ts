import type { User } from '../shared/state.ts';

export function describeAccount(user: User): Pick<User, 'id' | 'role' | 'name' | 'email'> {
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}
