'use client';

import { useEffect, useState } from 'react';
import { preselectedCourse, type CourseOption } from './preselect';

/**
 * Published courses for the enquiry forms (C-08), from GET /api/courses (ISR-cached, revalidated
 * on every course write). One request per page load, shared by every form on the page.
 */
let pending: Promise<CourseOption[]> | null = null;

function load(): Promise<CourseOption[]> {
  // no-store: skip the browser's own cache, which would otherwise serve a stale list (the response's
  // stale-while-revalidate applies to browsers too). The server/CDN cache still answers.
  pending ??= fetch('/api/courses', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .then((d: { items?: CourseOption[] }) => d.items ?? [])
    .catch(() => {
      pending = null; // allow a retry on the next mount
      return [];
    });
  return pending;
}

export function useCourseOptions(): CourseOption[] {
  const [options, setOptions] = useState<CourseOption[]>([]);
  useEffect(() => {
    let alive = true;
    void load().then((o) => alive && setOptions(o));
    return () => {
      alive = false;
    };
  }, []);
  return options;
}

/**
 * Pre-selects the course named by ?course=<slug> once the options are loaded (only a listed,
 * published course; anything else is ignored), then brings the form into view when the URL
 * targets it. `select(slug)` sets the form's course field; option values are course slugs (P5,
 * the enquiry API checks the slug is a published course and puts its title in the email).
 */
export function usePreselectCourse(options: CourseOption[], select: (slug: string) => void, anchorId?: string) {
  useEffect(() => {
    if (options.length === 0) return;
    const match = preselectedCourse(window.location.search, options);
    if (!match) return;
    select(match.slug);
    if (anchorId && window.location.hash === `#${anchorId}`) return scrollWhenReady(anchorId);
  }, [options]);
}

/**
 * The site's loading screen locks scrolling and the page transition scrolls to the top shortly
 * after a navigation, so wait until both are done (body.loaded, scrolling allowed, > 600 ms).
 */
function scrollWhenReady(anchorId: string): () => void {
  const started = Date.now();
  const timer = window.setInterval(() => {
    const ready = document.body.classList.contains('loaded') && document.body.style.overflow !== 'hidden' && Date.now() - started > 600;
    if (!ready && Date.now() - started < 8000) return;
    window.clearInterval(timer);
    document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);
  return () => window.clearInterval(timer);
}
