import { getUser } from '../repos/users.js';

export type Role = 'super' | 'admin' | 'usuario';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Read from process.env on each call so it follows the current configuration. */
export function superAdmins(): Set<string> {
  return new Set(
    (process.env.SUPER_ADMINS ?? '')
      .split(',')
      .map(normalizeEmail)
      .filter((e) => e.length > 0),
  );
}

export async function resolveRole(email: string): Promise<Role | null> {
  const e = normalizeEmail(email);
  if (superAdmins().has(e)) return 'super';
  const u = await getUser(e);
  if (u && (u.role === 'admin' || u.role === 'usuario')) return u.role;
  return null;
}
