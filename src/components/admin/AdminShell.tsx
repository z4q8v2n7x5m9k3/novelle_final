'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ToastProvider } from '@/components/admin/ui';
import { ADMIN_NAV, isActive } from './nav';
import type { Role } from '@/lib/auth/roles';

/**
 * Admin chrome: skip link, sidebar (collapsible below 900px, Escape closes, focus moves into
 * the drawer and back to the toggle), sticky top bar. Server-rendered content comes in via
 * `topbar` and `children`.
 */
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

  const items = ADMIN_NAV.filter((item) => !item.roles || item.roles.includes(role));

  return (
    <ToastProvider>
      <a className="adm-skip" href="#adm-main">
        Skip to content
      </a>
      <div className="adm-shell" data-nav-open={open}>
        <aside className="adm-sidebar" id="adm-sidebar" ref={navRef} aria-label="Admin">
          <Link href="/admin" className="adm-brand">
            <span className="adm-brand-name">Al Novelle</span>
            <span className="adm-brand-sub">Website admin</span>
            <span className="adm-brand-rule" aria-hidden="true" />
          </Link>
          <nav className="adm-nav" aria-label="Admin sections">
            <ul>
              {items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} aria-current={[item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h)) ? 'page' : undefined}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <button type="button" className="adm-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} />
        <div className="adm-main-wrap">
          <header className="adm-topbar">
            <button
              ref={toggleRef}
              type="button"
              className="adm-btn adm-btn--secondary adm-btn--sm adm-menu-toggle"
              aria-expanded={open}
              aria-controls="adm-sidebar"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? 'Close menu' : 'Menu'}
            </button>
            {topbar}
          </header>
          <main id="adm-main" className="adm-main" tabIndex={-1}>
            {banner}
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
