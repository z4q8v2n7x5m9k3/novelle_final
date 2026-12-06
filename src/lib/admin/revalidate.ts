import 'server-only';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/data/public';

/**
 * Called after every blog write (B-03, B-06, B-14). Tags expire immediately ({ expire: 0 }) so
 * an unpublished or deleted article is gone on the very next request, not served stale once.
 * Scheduled posts need no call: the public pages revalidate every 60 s (DECISIONS #52).
 */
export function revalidateBlog(slugs: (string | null | undefined)[] = []) {
  const now = { expire: 0 };
  revalidateTag(CACHE_TAGS.posts, now);
  revalidateTag(CACHE_TAGS.redirects, now);
  for (const slug of new Set(slugs.filter((s): s is string => Boolean(s)))) {
    revalidateTag(CACHE_TAGS.post(slug), now);
    revalidatePath(`/blog/${slug}`);
  }
  revalidatePath('/blog');
  revalidatePath('/');
  revalidatePath('/sitemap.xml');
}
