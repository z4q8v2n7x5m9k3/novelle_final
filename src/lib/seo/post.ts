import { SEO_LIMITS } from '@/lib/validation/common';

/**
 * SEO fallbacks for articles (S-01, S-02). Blank SEO fields fall back to the article's own
 * title / excerpt / body text; the canonical defaults to the article's own absolute URL.
 * Pure (no HTML parser) so the editor preview and the public page compute the same values:
 * callers pass the body as plain text (htmlToText on the server, textContent in the editor).
 */

export const DEFAULT_SITE_URL = 'https://novelle.ae';

export type PostSeoSource = {
  title: string;
  slug: string;
  excerpt?: string | null;
  body_text?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  robots_index?: boolean | null;
  robots_follow?: boolean | null;
};

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
}

/** Cuts at a word boundary and adds an ellipsis when the text is longer than `max`. */
export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

export function seoTitle(post: PostSeoSource): string {
  return post.seo_title?.trim() || post.title.trim();
}

export function seoDescription(post: PostSeoSource): string {
  const own = post.seo_description?.trim();
  if (own) return own;
  const excerpt = post.excerpt?.trim();
  if (excerpt) return truncate(excerpt, SEO_LIMITS.description.max);
  return truncate(post.body_text ?? '', SEO_LIMITS.description.max);
}

export function postPath(slug: string): string {
  return `/blog/${slug}`;
}

export function canonicalUrl(post: PostSeoSource, base: string = siteUrl()): string {
  return post.canonical_url?.trim() || `${base}${postPath(post.slug)}`;
}

export function robotsOf(post: PostSeoSource): { index: boolean; follow: boolean } {
  return { index: post.robots_index !== false, follow: post.robots_follow !== false };
}

/** Counter colour for S-01: within range, short or long. */
export function lengthStatus(length: number, kind: 'title' | 'description'): 'ok' | 'short' | 'long' {
  const { min, max } = SEO_LIMITS[kind];
  if (length > max) return 'long';
  if (length < min) return 'short';
  return 'ok';
}
