import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo/post';
import { DISALLOWED_PATHS, isIndexableDeployment } from '@/lib/seo/indexing';

/**
 * robots.txt (S-05). Production: crawl everything except /admin and /api, and point at the
 * sitemap. Any other environment (Vercel preview, local): disallow everything.
 */
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  if (!isIndexableDeployment()) {
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: DISALLOWED_PATHS }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
