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
