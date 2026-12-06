import 'server-only';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/data/public';

/**
 * Called after every blog write (B-03, B-06, B-14). The blog pages are ISR (revalidate = 60) and
 * their reads are uncached (DECISIONS #65), so revalidating the paths is what makes a change show
 * on the next request: the touched articles, every article page (related posts, author and
 * category names), /blog, the home page and the sitemap. The tags are kept expired as well for
 * any tagged read. Scheduled posts need no call: the pages regenerate every 60 s (DECISIONS #52).
 */
export function revalidateBlog(slugs: (string | null | undefined)[] = []) {
  const now = { expire: 0 };
  revalidateTag(CACHE_TAGS.posts, now);
  revalidateTag(CACHE_TAGS.redirects, now);
  for (const slug of new Set(slugs.filter((s): s is string => Boolean(s)))) {
    revalidateTag(CACHE_TAGS.post(slug), now);
    revalidatePath(`/blog/${slug}`);
  }
  revalidatePath('/blog/[slug]', 'page');
  revalidatePath('/blog');
  revalidatePath('/');
  revalidatePath('/sitemap.xml');
}

/**
 * Called after every course or trainer write (C-09, C-10, C-12). Course pages, the listing, the
 * homepage strip and hero, the enquiry forms' course list and the sitemap all read published
 * courses directly in ISR pages (single cache layer, as for the blog), so revalidating the paths
 * makes changes show on the next request. `slugs` are the touched course slugs, old and new.
 */
export function revalidateCourses(slugs: (string | null | undefined)[] = []) {
  const now = { expire: 0 };
  revalidateTag(CACHE_TAGS.courses, now);
  revalidateTag(CACHE_TAGS.redirects, now);
  for (const slug of new Set(slugs.filter((s): s is string => Boolean(s)))) {
    revalidateTag(CACHE_TAGS.course(slug), now);
    revalidatePath(`/courses/${slug}`);
  }
  revalidatePath('/courses/[slug]', 'page'); // related courses and trainer details on every page
  revalidatePath('/courses');
  revalidatePath('/');
  revalidatePath('/api/courses');
  revalidatePath('/sitemap.xml');
}

/**
 * Called after every settings or SEO save (P5). Settings feed the root layout (contact details,
 * JSON-LD, default metadata), every page's metadata, the sitemap and robots, so the whole layout
 * is revalidated and the cached settings read (tag `settings`) is expired.
 */
export function revalidateSettings() {
  revalidateTag(CACHE_TAGS.settings, { expire: 0 });
  revalidatePath('/', 'layout');
  revalidatePath('/sitemap.xml');
  revalidatePath('/robots.txt');
}
