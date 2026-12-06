/** Staff roles (A-01). The database is the source of truth: public.profiles.role. */
export const ROLES = ['admin', 'content_editor'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  content_editor: 'Content editor',
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export const STAFF: readonly Role[] = ROLES;
export const ADMIN_ONLY: readonly Role[] = ['admin'];
