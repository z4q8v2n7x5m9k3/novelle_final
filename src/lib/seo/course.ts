import { SEO_LIMITS } from '@/lib/validation/common';
import { siteUrl, truncate } from './post';

/**
 * Course SEO (C-13, S-01, S-02, S-07, S-08, S-10). Pure functions shared by the editor preview,
 * generateMetadata and the JSON-LD on /courses/[slug]. Blank SEO fields fall back to the title
 * and the tagline (then the overview text); the canonical defaults to the course's own URL.
 */

export type CourseSeoSource = {
  title: string;
  slug: string;
  tagline?: string | null;
  overview_text?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  robots_index?: boolean | null;
  robots_follow?: boolean | null;
};

export function coursePath(slug: string): string {
  return `/courses/${slug}`;
}

export function courseSeoTitle(c: CourseSeoSource): string {
  return c.seo_title?.trim() || c.title.trim();
}

export function courseSeoDescription(c: CourseSeoSource): string {
  const own = c.seo_description?.trim();
  if (own) return own;
  const tagline = c.tagline?.trim();
  if (tagline) return truncate(tagline, SEO_LIMITS.description.max);
  return truncate(c.overview_text ?? '', SEO_LIMITS.description.max);
}

export function courseCanonicalUrl(c: CourseSeoSource, base: string = siteUrl()): string {
  return c.canonical_url?.trim() || `${base}${coursePath(c.slug)}`;
}

/**
 * A price for schema.org Offer, only when the fee text clearly states one amount in AED, e.g.
 * "AED 3,500", "3500 AED", "AED 3,500 + VAT". Ranges, "from", several amounts or other currencies
 * return null, and then no Offer is emitted (never a guessed price).
 */
export function parseFee(fees: string | null | undefined): { price: string; currency: 'AED' } | null {
  const text = (fees ?? '').trim();
  if (!text || /\b(from|starting|up to|per|each|monthly|instal)/i.test(text)) return null;
  const amounts = text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  if (amounts.length !== 1 || /[-–]\s*\d/.test(text)) return null;
  if (!/\b(AED|Dhs?|dirhams?)\b/i.test(text)) return null;
  if (/\b(USD|EUR|GBP|\$|€|£)/i.test(text)) return null;
  const value = Number(amounts[0].replace(/,/g, ''));
  if (!Number.isFinite(value) || value <= 0) return null;
  return { price: value.toFixed(2).replace(/\.00$/, ''), currency: 'AED' };
}

// JSON-LD builders (Course, BreadcrumbList, FAQPage) live in ./jsonld (P5: one connected graph).
