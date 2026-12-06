import { MetadataRoute } from 'next';
import { getPostSummaries, getPublishedCourses } from '@/lib/data/public';

/**
 * Static pages plus every live, indexable article and course with lastmod from updated_at (S-04).
 * Drafts, scheduled and noindex items are excluded. Revalidates every 60 s
 * so new and scheduled posts appear without a redeploy (B-05).
 */
export const revalidate = 60;

async function postEntries(baseUrl: string): Promise<MetadataRoute.Sitemap> {
  try {
    const posts = await getPostSummaries();
    return posts
      .filter((p) => p.robots_index !== false)
      .map((p) => ({ url: `${baseUrl}/blog/${p.slug}`, lastModified: new Date(p.updated_at), changeFrequency: 'monthly' as const, priority: 0.7 }));
  } catch {
    return []; // Database unreachable: still serve the static pages.
  }
}

async function courseEntries(baseUrl: string): Promise<MetadataRoute.Sitemap> {
  try {
    const courses = await getPublishedCourses();
    return courses
      .filter((c) => c.robots_index !== false)
      .map((c) => ({ url: `${baseUrl}/courses/${c.slug}`, lastModified: new Date(c.updated_at), changeFrequency: 'weekly' as const, priority: 0.8 }));
  } catch {
    return []; // Database unreachable: still serve the static pages.
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://novelle.ae';
  const [posts, courses] = await Promise.all([postEntries(baseUrl), courseEntries(baseUrl)]);
  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/courses`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/gallery`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    ...courses,
    ...posts,
  ];
}
