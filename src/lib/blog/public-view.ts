import { dubaiDate } from '@/lib/time/dubai';
import type { PostSummary } from '@/lib/data/public';

/**
 * Display helpers for the public blog (B-13). The pre-CMS pages showed the categories in this
 * order and dates as YYYY-MM-DD; keeping both keeps the visual baseline (D-01). Categories added
 * later in the admin follow, alphabetically.
 */
export const LEGACY_CATEGORY_ORDER = ['Laser Therapy', 'Career Guidance', 'Industry Trends', 'Skin Science', 'Beauty Education'];

export function orderCategories(names: string[]): string[] {
  const rank = (n: string) => {
    const i = LEGACY_CATEGORY_ORDER.indexOf(n);
    return i === -1 ? LEGACY_CATEGORY_ORDER.length : i;
  };
  return [...new Set(names)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export function primaryCategory(categories: { name: string }[]): string {
  return orderCategories(categories.map((c) => c.name))[0] ?? '';
}

/** "2025-05-10": the publish date on the Dubai calendar. */
export function displayDate(publishedAt: string | null): string {
  return dubaiDate(publishedAt);
}

export function toCard(p: PostSummary) {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt ?? '',
    category: primaryCategory(p.categories),
    categories: p.categories.map((c) => c.name),
    coverImage: p.featured_image_url ?? '',
    coverAlt: p.featured_image_alt ?? p.title,
    readTime: p.read_time ?? '',
    date: displayDate(p.published_at),
  };
}
