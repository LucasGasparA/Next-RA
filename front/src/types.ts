export type Role = 'super' | 'admin' | 'usuario';

export interface Me {
  email: string;
  name: string;
  role: Role;
}

export interface DashboardResponse {
  data: unknown;
  snapshots: unknown;
  hasToken: boolean;
  demo: boolean;
  user: Me;
}

export const ROLE_LABELS: Record<Role, string> = {
  super: 'Super admin',
  admin: 'Admin',
  usuario: 'Usuário',
};

export function isAdmin(role: Role): boolean {
  return role === 'admin' || role === 'super';
}
