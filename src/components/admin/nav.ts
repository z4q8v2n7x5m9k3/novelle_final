import type { Role } from '@/lib/auth/roles';
import type { IconName } from './icons';

/** `also`: other paths that highlight this entry. */
export type NavItem = { href: string; label: string; icon: IconName; roles?: readonly Role[]; also?: string[] };
export type NavGroup = { label: string; items: NavItem[] };

/** Sidebar groups (P2 admin shell; A-07 hides Users from editors). `roles` limits visibility; pages enforce access themselves. */
export const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ href: '/admin', label: 'Dashboard', icon: 'dashboard' }],
  },
  {
    label: 'Content',
    items: [
      { href: '/admin/blog', label: 'Blog', icon: 'blog' },
      { href: '/admin/courses', label: 'Courses', icon: 'courses' },
      { href: '/admin/media', label: 'Media', icon: 'media' },
      { href: '/admin/authors', label: 'Authors & Trainers', icon: 'authors', also: ['/admin/trainers'] },
      { href: '/admin/categories', label: 'Categories & Tags', icon: 'tags', also: ['/admin/tags'] },
    ],
  },
  {
    label: 'Settings',
    items: [
      { href: '/admin/seo', label: 'SEO Settings', icon: 'seo' },
      { href: '/admin/settings', label: 'Site Settings', icon: 'settings', roles: ['admin'] },
      { href: '/admin/users', label: 'Users', icon: 'users', roles: ['admin'] },
      { href: '/admin/account', label: 'Account', icon: 'account' },
    ],
  },
];

/** Flat list in sidebar order. */
export const ADMIN_NAV: NavItem[] = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

export function isActive(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav entry the current path belongs to (for the top bar). */
export function activeItem(pathname: string): NavItem | undefined {
  return ADMIN_NAV.find((item) => [item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h)));
}
