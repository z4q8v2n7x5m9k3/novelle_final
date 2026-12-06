import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables } from '@/types/database';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { countImagesWithoutAlt, htmlToText, listImages, sanitizeHtml } from '@/lib/sanitize';
import { fieldErrorsFrom } from '@/lib/api/json';
import { postInputSchema, type PostInput } from '@/lib/validation/post';
import { SLUG_MAX, slugify } from '@/lib/validation/common';
import { postState, type PostState } from '@/lib/blog/status';

/**
 * Blog admin data (B-01..B-06, B-10..B-12). Every caller must have passed requireRole(STAFF);
 * queries use the signed-in staff client so RLS applies as a second guard. Writes go through the
 * save_post() RPC: post + categories + tags in one transaction, with the optimistic-concurrency
 * check (updated_at) done under a row lock.
 */

type Db = SupabaseClient<Database>;

export const ADMIN_PAGE_SIZE = 20;
export const POST_SORTS = ['updated', 'published', 'title'] as const;
export type PostSort = (typeof POST_SORTS)[number];
export const POST_STATES: PostState[] = ['draft', 'scheduled', 'published', 'unpublished'];

export class PostError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'STALE' | 'SLUG_TAKEN' | 'VALIDATION' | 'FAILED',
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

export type PostListRow = {
  id: string;
  title: string;
  slug: string;
  status: string;
  published_at: string | null;
  updated_at: string;
  state: PostState;
  author: { id: string; name: string } | null;
  categories: { id: string; name: string }[];
  updatedBy: string | null;
};

export type PostListQuery = {
  q?: string;
  state?: PostState | '';
  category?: string;
  author?: string;
  sort?: PostSort;
  dir?: 'asc' | 'desc';
  page?: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Names for "last updated by". Profiles are admin-readable only under RLS, so this server-only
 *  lookup uses the service role and returns display names only. */
async function staffNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0 || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new Map();
  const { data } = await createSupabaseAdminClient().from('profiles').select('id, full_name, email').in('id', unique);
  return new Map((data ?? []).map((p) => [p.id, p.full_name || p.email || 'Staff']));
}

export async function listPostsAdmin(db: Db, query: PostListQuery) {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const sort: PostSort = POST_SORTS.includes(query.sort as PostSort) ? (query.sort as PostSort) : 'updated';
  const ascending = query.dir === 'asc';
  const nowIso = new Date().toISOString();
  const category = query.category && UUID.test(query.category) ? query.category : null;

  let select =
    'id, title, slug, status, published_at, updated_at, updated_by, author:authors(id, name), post_categories(category:categories(id, name))';
  if (category) select += ', cat_filter:post_categories!inner(category_id)';

  let q = db.from('posts').select(select, { count: 'exact' });
  if (category) q = q.eq('cat_filter.category_id', category);
  if (query.author && UUID.test(query.author)) q = q.eq('author_id', query.author);
  const term = (query.q ?? '').replace(/[%,()*\\]/g, ' ').trim().slice(0, 100);
  if (term) q = q.ilike('title', `%${term}%`);
  switch (query.state) {
    case 'draft':
      q = q.eq('status', 'draft').is('published_at', null);
      break;
    case 'unpublished':
      q = q.eq('status', 'draft').not('published_at', 'is', null);
      break;
    case 'scheduled':
      q = q.eq('status', 'published').gt('published_at', nowIso);
      break;
    case 'published':
      q = q.eq('status', 'published').lte('published_at', nowIso);
      break;
  }
  const column = sort === 'title' ? 'title' : sort === 'published' ? 'published_at' : 'updated_at';
  q = q.order(column, { ascending, nullsFirst: false }).order('id');
  const from = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error, count } = await q.range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw new PostError('FAILED', 'Could not load posts.', 502);

  type Row = {
    id: string;
    title: string;
    slug: string;
    status: string;
    published_at: string | null;
    updated_at: string;
    updated_by: string | null;
    author: { id: string; name: string } | null;
    post_categories: { category: { id: string; name: string } | null }[];
  };
  const rows = (data ?? []) as unknown as Row[];
  const names = await staffNames(rows.map((r) => r.updated_by).filter((v): v is string => Boolean(v)));
  const now = Date.now();
  const items: PostListRow[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    status: r.status,
    published_at: r.published_at,
    updated_at: r.updated_at,
    state: postState(r, now),
    author: r.author,
    categories: r.post_categories.map((pc) => pc.category).filter((c): c is { id: string; name: string } => c !== null),
    updatedBy: r.updated_by ? (names.get(r.updated_by) ?? null) : null,
  }));
  const total = count ?? 0;
  return { items, total, page, pageSize: ADMIN_PAGE_SIZE, pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)), sort, dir: ascending ? 'asc' : 'desc' };
}

export type EditablePost = Tables<'posts'> & { category_ids: string[]; tag_ids: string[] };

export async function getPostForEdit(db: Db, id: string): Promise<EditablePost | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await db
    .from('posts')
    .select('*, post_categories(category_id), post_tags(tag_id)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new PostError('FAILED', 'Could not load the post.', 502);
  if (!data) return null;
  const { post_categories, post_tags, ...post } = data as unknown as Tables<'posts'> & {
    post_categories: { category_id: string }[];
    post_tags: { tag_id: string }[];
  };
  return { ...post, category_ids: post_categories.map((c) => c.category_id), tag_ids: post_tags.map((t) => t.tag_id) };
}

/** Estimated reading time, e.g. "4 min read" (200 words per minute). */
export function estimateReadTime(text: string): string {
  const words = text.split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}

function mediaBase(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url ? `${url.replace(/\/+$/, '')}/storage/v1/object/public/media/` : null;
}

/**
 * Validate + sanitise an editor payload (B-01, B-10, B-15). Returns field errors keyed like the
 * form. Images must come from the media library (or the site's own /public assets) and have alt.
 */
export function preparePost(raw: unknown): { ok: true; data: PostInput } | { ok: false; fieldErrors: Record<string, string> } {
  const parsed = postInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const input = parsed.data;
  const fieldErrors: Record<string, string> = {};

  const content = sanitizeHtml(input.content_html);
  const text = htmlToText(content);
  if (!text && !/<(img|iframe)\b/.test(content)) fieldErrors.content_html = 'Body is required';

  const missingAlt = countImagesWithoutAlt(content);
  if (missingAlt > 0) {
    fieldErrors.content_html = `Every image needs alt text: ${missingAlt} ${missingAlt === 1 ? 'image is' : 'images are'} missing it. Click the image, then the image button, and fill in "Alternative description".`;
  }
  const base = mediaBase();
  const foreign = listImages(content).filter((img) => !img.src.startsWith('/') && !(base && img.src.startsWith(base)));
  if (foreign.length > 0 && !fieldErrors.content_html) {
    fieldErrors.content_html = 'Images must be uploaded through the media library. Remove pasted or external images and insert them again.';
  }
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  return {
    ok: true,
    data: {
      ...input,
      content_html: content,
      read_time: input.read_time ?? estimateReadTime(text),
      // Publishing without a date means "now"; the DB trigger would do the same.
      published_at: input.status === 'published' && !input.published_at ? new Date().toISOString() : input.published_at,
    },
  };
}

function mapSaveError(error: { code?: string; message: string }): never {
  if (error.code === '23505') {
    const msg = 'Another post already uses this slug.';
    throw new PostError('SLUG_TAKEN', msg, 400, { slug: msg });
  }
  if (error.message.startsWith('STALE')) {
    throw new PostError('STALE', 'This post was updated by someone else — reload or overwrite.', 409);
  }
  if (error.message.startsWith('NOT_FOUND')) throw new PostError('NOT_FOUND', 'That post no longer exists.', 404);
  if (error.code === '23514') throw new PostError('VALIDATION', 'Some fields are not valid.', 400);
  throw new PostError('FAILED', 'The post could not be saved.', 502);
}

export type SavedPost = { id: string; slug: string; updated_at: string; status: string; published_at: string | null; previousSlug: string | null };

/**
 * Create (id null) or update. `expectedUpdatedAt` is the exact string the editor loaded; it is
 * compared in SQL, never through a JS Date (microseconds would be lost).
 */
export async function savePost(db: Db, id: string | null, expectedUpdatedAt: string | null, input: PostInput): Promise<SavedPost> {
  let previousSlug: string | null = null;
  if (id) {
    const { data } = await db.from('posts').select('slug').eq('id', id).maybeSingle();
    previousSlug = data?.slug ?? null;
  }
  const { category_ids, tag_ids, ...post } = input;
  const { data, error } = await db.rpc('save_post', {
    // The generated type marks p_id as string; SQL accepts null for "create".
    p_id: id as string,
    p_expected_updated_at: expectedUpdatedAt as string,
    p_post: post,
    p_category_ids: category_ids,
    p_tag_ids: tag_ids,
  });
  if (error) mapSaveError(error);
  const row = data?.[0];
  if (!row) throw new PostError('FAILED', 'The post could not be saved.', 502);
  // PostgREST serialises timestamptz with microseconds, so this string round-trips exactly.
  return { ...row, previousSlug };
}

export async function deletePost(db: Db, id: string): Promise<string> {
  const { data, error } = await db.from('posts').delete().eq('id', id).select('slug');
  if (error) throw new PostError('FAILED', 'The post could not be deleted.', 502);
  if (!data || data.length === 0) throw new PostError('NOT_FOUND', 'That post no longer exists.', 404);
  return data[0].slug;
}

export async function isSlugAvailable(db: Db, slug: string, excludeId: string | null): Promise<boolean> {
  let q = db.from('posts').select('id').eq('slug', slug);
  if (excludeId && UUID.test(excludeId)) q = q.neq('id', excludeId);
  const { data, error } = await q.limit(1);
  if (error) throw new PostError('FAILED', 'Could not check the slug.', 502);
  return (data ?? []).length === 0;
}

async function freeSlug(db: Db, base: string): Promise<string> {
  const root = slugify(base).slice(0, SLUG_MAX - 8) || 'post';
  for (let n = 1; n < 50; n++) {
    const candidate = n === 1 ? `${root}-copy` : `${root}-copy-${n}`;
    if (await isSlugAvailable(db, candidate, null)) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/** "Duplicate as draft": same content and terms, new slug, never published. */
export async function duplicatePost(db: Db, id: string): Promise<SavedPost> {
  const source = await getPostForEdit(db, id);
  if (!source) throw new PostError('NOT_FOUND', 'That post no longer exists.', 404);
  const input: PostInput = {
    title: `Copy of ${source.title}`.slice(0, 200),
    slug: await freeSlug(db, source.slug),
    excerpt: source.excerpt,
    content_html: source.content_html,
    featured_image_url: source.featured_image_url,
    featured_image_alt: source.featured_image_alt,
    author_id: source.author_id,
    status: 'draft',
    published_at: null,
    read_time: source.read_time,
    category_ids: source.category_ids,
    tag_ids: source.tag_ids,
    seo_title: source.seo_title,
    seo_description: source.seo_description,
    canonical_url: null,
    og_image_url: source.og_image_url,
    robots_index: source.robots_index,
    robots_follow: source.robots_follow,
  };
  return savePost(db, null, null, input);
}
