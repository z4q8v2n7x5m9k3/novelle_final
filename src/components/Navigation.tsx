'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { withWhatsapp } from '@/lib/settings/format';
import { LOGOMARK_IMG } from '@/lib/images/optimized';
import InstagramIcon from '@/components/icons/InstagramIcon';

const links = [
  ['01', 'Home', '/'],
  ['02', 'About', '/about'],
  ['03', 'Courses', '/courses'],
  ['04', 'Gallery', '/gallery'],
  ['05', 'Blog', '/blog'],
  ['06', 'Contact', '/contact'],
];

export default function Navigation() {
  const { whatsapp, social } = useSiteSettings();
  const instagram = social.instagram;
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => setMobileMenuOpen(false), [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileMenuOpen]);

  const isActive = (href: string) => href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <header className={`navbar ${scrolled ? 'scrolled' : ''} ${mobileMenuOpen ? 'mobile-menu-active' : ''}`}>
      <div className="navbar-inner">
        <div className="navbar-logo">
          <Link href="/" aria-label="Al Novelle home">
            <img src="/logos/wordmark_%20gold1.svg" alt="Al Novelle" />
          </Link>
        </div>

        <nav className="navbar-links desktop-only" aria-label="Primary navigation">
          {links.map(([, label, href]) => (
            <Link href={href} className={`nav-link ${isActive(href) ? 'active' : ''}`} key={href}>{label}</Link>
          ))}
        </nav>

        <div className="navbar-cta desktop-only">
          {instagram && (
            <a
              href={instagram}
              target="_blank"
              rel="noopener noreferrer me"
              aria-label="Al Novelle on Instagram"
              className="navbar-instagram"
            >
              <InstagramIcon size={19} brand />
            </a>
          )}
          <Link href="/contact#admissions" className="btn-premium">
            <span className="btn-icon-wrapper"><img {...LOGOMARK_IMG} alt="" /></span>
            Apply Today
          </Link>
        </div>

        <div className="mobile-actions-wrapper">
          <Link href="/contact#admissions" className="mobile-cta">
            <span><img {...LOGOMARK_IMG} alt="" /></span>
            Apply
          </Link>
          <button
            className="mobile-hamburger"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            <i /><i />
          </button>
        </div>
      </div>

      <button
        className={`mobile-menu-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-label="Close navigation"
        tabIndex={mobileMenuOpen ? 0 : -1}
      />

      <aside className={`mobile-drawer ${mobileMenuOpen ? 'open' : ''}`} aria-hidden={!mobileMenuOpen}>
        <nav className="mobile-menu-grid" aria-label="Mobile navigation">
          {links.map(([, label, href]) => (
            <Link href={href} className={`mobile-nav-link ${isActive(href) ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)} key={href}>
              <strong>{label}</strong>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </Link>
          ))}
        </nav>
        <div className="mobile-menu-footer">
          <Link href="/contact#admissions" className="mobile-menu-primary" onClick={() => setMobileMenuOpen(false)}>Apply today</Link>
          <a href={withWhatsapp("https://wa.me/971507629543", whatsapp)} className="mobile-menu-secondary" target="_blank" rel="noopener noreferrer">WhatsApp us</a>
          {instagram && (
            <a href={instagram} className="mobile-menu-secondary" target="_blank" rel="noopener noreferrer me" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '9px' }}>
              <InstagramIcon size={17} brand /> Instagram
            </a>
          )}
        </div>
      </aside>
    </header>
  );
}
