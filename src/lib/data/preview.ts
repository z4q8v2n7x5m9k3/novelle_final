import 'server-only';
import { draftMode } from 'next/headers';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { COURSE_DETAIL_SELECT, shapeCourseDetail, type PublicCourseDetail, type PublicPost } from './public';

/**
 * Staff preview of drafts and scheduled posts (B-04). Only when Draft Mode is on AND the visitor
 * is signed-in staff (role re-checked here, not trusted from the cookie). Reads with the staff
 * session, so RLS still decides what is visible. Never cached.
 */
export async function getPostPreview(slug: string): Promise<PublicPost | null> {
  if (!(await draftMode()).isEnabled) return null;
  const auth = await requireRole(STAFF);
  if (!auth.ok) return null;
  const { data, error } = await auth.session.supabase
    .from('posts')
    .select('*, author:authors(*), post_categories(category:categories(*)), post_tags(tag:tags(*))')
    .eq('slug', slug)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as PublicPost & {
    post_categories: { category: PublicPost['categories'][number] | null }[];
    post_tags: { tag: PublicPost['tags'][number] | null }[];
  };
  const { post_categories, post_tags, ...post } = row;
  return {
    ...post,
    categories: post_categories.map((pc) => pc.category).filter((c): c is PublicPost['categories'][number] => c !== null),
    tags: post_tags.map((pt) => pt.tag).filter((t): t is PublicPost['tags'][number] => t !== null),
  };
}

/**
 * Staff preview of a course in any state (C-09). Same rules as posts: Draft Mode on AND signed-in
 * staff (re-checked), read with the staff session so RLS applies, shaped exactly like the public
 * read so the page renders identically. Never cached.
 */
export async function getCoursePreview(slug: string): Promise<PublicCourseDetail | null> {
  if (!(await draftMode()).isEnabled) return null;
  const auth = await requireRole(STAFF);
  if (!auth.ok) return null;
  const { data, error } = await auth.session.supabase.from('courses').select(COURSE_DETAIL_SELECT).eq('slug', slug).maybeSingle();
  if (error || !data) return null;
  return shapeCourseDetail(data);
}
