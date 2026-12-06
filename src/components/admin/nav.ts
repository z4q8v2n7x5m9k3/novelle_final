import type { Role } from '@/lib/auth/roles';

/** `also`: other paths that highlight this entry. */
export type NavItem = { href: string; label: string; roles?: readonly Role[]; also?: string[] };

/** Sidebar order (P2 admin shell; A-07 hides Users from editors). `roles` limits visibility; pages enforce access themselves. */
export const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/blog', label: 'Blog' },
  { href: '/admin/courses', label: 'Courses' },
  { href: '/admin/media', label: 'Media' },
  { href: '/admin/authors', label: 'Authors' },
  { href: '/admin/categories', label: 'Categories & Tags', also: ['/admin/tags'] },
  { href: '/admin/seo', label: 'SEO Settings' },
  { href: '/admin/settings', label: 'Site Settings' },
  { href: '/admin/users', label: 'Users', roles: ['admin'] },
  { href: '/admin/account', label: 'Account' },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}
