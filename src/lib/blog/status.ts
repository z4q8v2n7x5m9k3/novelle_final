/**
 * Admin-facing post state (B-04..B-06). The database has two statuses; the admin shows four:
 *  - Draft:       status draft, never public (it may hold a publish date for later)
 *  - Unpublished: status draft, but it was public before (posts.unpublished_at, set by the database)
 *  - Scheduled:   status published, publish date in the future (not public yet)
 *  - Published:   status published, publish date now or past (public)
 */
export type PostState = 'draft' | 'unpublished' | 'scheduled' | 'published';

export function postState(post: { status: string; published_at: string | null; unpublished_at: string | null }, now: number = Date.now()): PostState {
  if (post.status === 'published') {
    return post.published_at && Date.parse(post.published_at) > now ? 'scheduled' : 'published';
  }
  return post.unpublished_at ? 'unpublished' : 'draft';
}

export const POST_STATE_LABELS: Record<PostState, string> = {
  draft: 'Draft',
  unpublished: 'Unpublished',
  scheduled: 'Scheduled',
  published: 'Published',
};

export const POST_STATE_TONES: Record<PostState, 'neutral' | 'gold' | 'success' | 'danger'> = {
  draft: 'neutral',
  unpublished: 'danger',
  scheduled: 'gold',
  published: 'success',
};
