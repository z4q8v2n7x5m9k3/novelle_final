import type { MetadataRoute } from 'next';
import { getPostSummaries, getPublishedCourses, getSettingsUpdatedAt, getSiteSettings } from '@/lib/data/public';
import { siteUrl } from '@/lib/seo/post';
import { canonicalFor } from '@/lib/seo/metadata';
import { SEO_PAGES, SEO_PAGE_KEYS, type SeoPageKey } from '@/lib/validation/settings';

/**
 * sitemap.xml (S-04). Static pages, live articles and live courses, each with a real lastmod:
 * items use their updated_at; a static page uses the newest of its own SEO settings, the sitewide
 * settings it shows (contact details, hours, homepage content) and, for listings, the newest item
 * listed. Drafts, scheduled posts and noindex items or pages are excluded. Regenerates every 60 s
 * and on every content or settings save, so it updates without a redeploy (B-05).
 */
export const revalidate = 60;

type Dated = { updated_at: string };

const newest = (...dates: (string | null | undefined)[]): Date | undefined => {
  const times = dates.filter((d): d is string => Boolean(d)).map((d) => new Date(d).getTime()).filter(Number.isFinite);
  return times.length ? new Date(Math.max(...times)) : undefined;
};

async function safe<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch {
    return fallback; // Database unreachable: still serve what we can.
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [posts, courses, stamps, settings] = await Promise.all([
    safe(getPostSummaries, [] as Awaited<ReturnType<typeof getPostSummaries>>),
    safe(getPublishedCourses, [] as Awaited<ReturnType<typeof getPublishedCourses>>),
    safe(getSettingsUpdatedAt, {} as Partial<Record<string, string>>),
    getSiteSettings(),
  ]);

  const liveCourses = courses.filter((c) => c.robots_index !== false);
  const livePosts = posts.filter((p) => p.robots_index !== false);
  const latest = (items: Dated[]) => items.map((i) => i.updated_at);
  // Shown on every page (header, footer, contact blocks).
  const sitewide = [stamps['brand.name'], stamps['contact.phone'], stamps['contact.email'], stamps['contact.address'], stamps['contact.hours'], stamps['contact.whatsapp']];

  const extra: Record<SeoPageKey, (string | null | undefined)[]> = {
    home: [stamps['homepage.content'], ...latest(courses), ...latest(posts.slice(0, 3))],
    about: [],
    courses: latest(courses),
    blog: latest(posts),
    gallery: [],
    contact: [stamps['contact.map_url'], stamps['contact.map_embed_url']],
  };
  const priority: Record<SeoPageKey, number> = { home: 1, about: 0.9, courses: 0.95, blog: 0.85, gallery: 0.8, contact: 0.85 };

  const staticPages: MetadataRoute.Sitemap = SEO_PAGE_KEYS.filter((page) => settings[`seo.page.${page}`].index).map((page) => ({
    url: canonicalFor(SEO_PAGES[page].path, base),
    lastModified: newest(stamps[`seo.page.${page}`], ...sitewide, ...extra[page]),
    changeFrequency: page === 'home' || page === 'courses' || page === 'blog' ? 'weekly' : 'monthly',
    priority: priority[page],
  }));

  return [
    ...staticPages,
    { url: canonicalFor('/sitemap', base), lastModified: newest(...sitewide), changeFrequency: 'monthly', priority: 0.3 },
    ...liveCourses.map((c) => ({ url: `${base}/courses/${c.slug}`, lastModified: new Date(c.updated_at), changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...livePosts.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: new Date(p.updated_at), changeFrequency: 'monthly' as const, priority: 0.7 })),
  ];
}
