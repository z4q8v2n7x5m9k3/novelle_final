'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ToastProvider } from '@/components/admin/ui';
import { Icon } from './icons';
import { ADMIN_NAV_GROUPS, activeItem, isActive } from './nav';
import type { Role } from '@/lib/auth/roles';

/**
 * Admin chrome: skip link, grouped sidebar (a drawer below 900px: Escape closes, focus moves into
 * the drawer and back to the toggle), sticky top bar with the current section, and a short
 * fade-in when the page changes. Server-rendered content comes in via `topbar` and `children`.
 */
/** Spins on the clicked sidebar link until the next page arrives, so a slow load never looks frozen. */
function NavPending() {
  const { pending } = useLinkStatus();
  return <span className="adm-nav-pending" data-pending={pending} aria-hidden="true" />;
}

export function AdminShell({ role, topbar, banner, children }: { role: Role; topbar: ReactNode; banner?: ReactNode; children: ReactNode }) {
  const pathname = usePathname() ?? '/admin';
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    navRef.current?.querySelector<HTMLElement>('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const groups = ADMIN_NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((item) => !item.roles || item.roles.includes(role)) })).filter(
    (g) => g.items.length > 0,
  );
  const current = activeItem(pathname);

  return (
    <ToastProvider>
      <a className="adm-skip" href="#adm-main">
        Skip to content
      </a>
      <div className="adm-shell" data-nav-open={open}>
        <aside className="adm-sidebar" id="adm-sidebar" ref={navRef} aria-label="Admin">
          <Link href="/admin" className="adm-brand">
            <span className="adm-brand-mark" aria-hidden="true">
              AN
            </span>
            <span className="adm-brand-text">
              <span className="adm-brand-name">Al Novelle</span>
              <span className="adm-brand-sub">Website admin</span>
            </span>
          </Link>
          <nav className="adm-nav" aria-label="Admin sections">
            {groups.map((group) => (
              <div className="adm-nav-group" key={group.label}>
                <p className="adm-nav-heading" aria-hidden="true">
                  {group.label}
                </p>
                <ul>
                  {group.items.map((item) => {
                    const active = [item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h));
                    return (
                      <li key={item.href}>
                        <Link href={item.href} aria-current={active ? 'page' : undefined}>
                          <Icon name={item.icon} />
                          <span>{item.label}</span>
                          <NavPending />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <a className="adm-sidebar-site" href="/" target="_blank" rel="noopener noreferrer">
            <Icon name="external" size={16} />
            <span>View website</span>
          </a>
        </aside>
        <button type="button" className="adm-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} />
        <div className="adm-main-wrap">
          <header className="adm-topbar">
            <button
              ref={toggleRef}
              type="button"
              className="adm-icon-btn adm-menu-toggle"
              aria-expanded={open}
              aria-controls="adm-sidebar"
              aria-label={open ? 'Close menu' : 'Menu'}
              onClick={() => setOpen((v) => !v)}
            >
              <Icon name={open ? 'close' : 'menu'} size={20} />
            </button>
            {current && (
              <p className="adm-topbar-title">
                <Icon name={current.icon} size={16} />
                <span>{current.label}</span>
              </p>
            )}
            {topbar}
          </header>
          <main id="adm-main" className="adm-main" tabIndex={-1}>
            {banner}
            {/* Keyed by path: each page fades in once; no transform remains afterwards (fixed/sticky children stay correct). */}
            <div className="adm-page" key={pathname}>
              {children}
            </div>
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
