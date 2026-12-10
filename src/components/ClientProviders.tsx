'use client';
import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import PageTransition from './PageTransition';
import LoadingScreen from './LoadingScreen';
import { SiteSettingsProvider } from './settings/SiteSettingsProvider';
import type { PublicSettings } from '@/lib/settings/format';

export default function ClientProviders({ children, settings }: { children: React.ReactNode; settings: PublicSettings }) {
  const pathname = usePathname();
  // The admin area has its own shell: no loading screen, page transition or scroll reveal.
  const isAdmin = pathname === '/admin' || pathname?.startsWith('/admin/');

  useEffect(() => {
    if (isAdmin) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      document.body.classList.add('loaded');
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    // threshold 0 + a bottom margin: reveal once 60px of the section is on screen. A percentage
    // threshold never fires for sections much taller than the screen, which left them blank.
    }, { threshold: 0, rootMargin: '0px 0px -60px 0px' });

    const setupElement = (el: HTMLElement) => {
      // Don't apply scroll hide to hero sections, header, or footer
      if (
        el.classList.contains('hero-section') || 
        el.classList.contains('hero-wrapper') ||
        el.classList.contains('no-scroll-reveal') ||
        el.tagName.toLowerCase() === 'header' ||
        el.tagName.toLowerCase() === 'footer'
      ) {
        el.classList.add('is-visible');
        return;
      }

      if (!el.classList.contains('scroll-reveal')) {
        el.classList.add('scroll-reveal');
      }

      observer.observe(el);
    };

    // Initial batch observation
    requestAnimationFrame(() => {
      document.querySelectorAll<HTMLElement>('.scroll-reveal, section').forEach(setupElement);
    });

    // Throttled observer for any lazy loaded elements
    let rafId: number | null = null;
    const mutation = new MutationObserver(() => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        document.querySelectorAll<HTMLElement>('section:not(.is-visible):not(.scroll-reveal)').forEach(setupElement);
        rafId = null;
      });
    });
    mutation.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutation.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [pathname, isAdmin]);

  if (isAdmin) return <SiteSettingsProvider value={settings}>{children}</SiteSettingsProvider>;

  return (
    <SiteSettingsProvider value={settings}>
      <LoadingScreen />
      <PageTransition>
        {children}
      </PageTransition>
    </SiteSettingsProvider>
  );
}
