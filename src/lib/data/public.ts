import 'server-only';
import { unstable_cache } from 'next/cache';
import type { Tables } from '@/types/database';
import { createSupabaseAnonClient } from '@/lib/supabase/anon';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { SETTINGS_KEYS, isSettingsKey, settingsSchemas, type SettingsValues } from '@/lib/validation/settings';

/**
 * Cached reads for public pages. Every query runs with the anon key, so RLS guarantees only
 * live content is returned; the explicit status/date filters are a second guard.
 *
 * Freshness: blog entries revalidate every POSTS_REVALIDATE_SECONDS (60 s), so a scheduled post
 * goes live without a redeploy (B-05, S-04); other entries every PUBLIC_REVALIDATE_SECONDS. Admin
 * writes call revalidateTag(tag, { expire: 0 }) for immediate updates (src/lib/admin/revalidate.ts).
 */
export const PUBLIC_REVALIDATE_SECONDS = 300;
/** Blog data refreshes at least every 60 s, so a scheduled post is public within a minute (B-05). */
export const POSTS_REVALIDATE_SECONDS = 60;

export const CACHE_TAGS = {
  posts: 'posts',
  post: (slug: string) => `post:${slug}`,
  courses: 'courses',
  course: (slug: string) => `course:${slug}`,
  settings: 'settings',
  redirects: 'redirects',
} as const;

export type Author = Tables<'authors'>;
export type Category = Tables<'categories'>;
export type Tag = Tables<'tags'>;
export type Trainer = Tables<'trainers'>;

export type PublicPost = Tables<'posts'> & {
  author: Author | null;
  categories: Category[];
  tags: Tag[];
};

export type PublicCourse = Tables<'courses'>;

export type PublicCourseDetail = PublicCourse & {
  modules: Tables<'course_modules'>[];
  faqs: Tables<'course_faqs'>[];
  batches: Tables<'course_batches'>[];
  trainers: (Trainer & { position: number })[];
};

export type Paginated<T> = { items: T[]; total: number; page: number; pageSize: number; pageCount: number };

const POST_SELECT =
  '*, author:authors(*), post_categories(category:categories(*)), post_tags(tag:tags(*))' as const;

type PostRowWithRelations = Tables<'posts'> & {
  author: Author | null;
  post_categories: { category: Category | null }[];
  post_tags: { tag: Tag | null }[];
};

function toPublicPost(row: PostRowWithRelations): PublicPost {
  const { post_categories, post_tags, ...post } = row;
  return {
    ...post,
    categories: post_categories.map((pc) => pc.category).filter((c): c is Category => c !== null),
    tags: post_tags.map((pt) => pt.tag).filter((t): t is Tag => t !== null),
  };
}

function nowIso() {
  return new Date().toISOString();
}

/** UTC calendar date; batches that have fully ended are hidden publicly (C-04). */
function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function fail(context: string, message: string): never {
  throw new Error(`[data/public] ${context}: ${message}`);
}

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

export const getPublishedPosts = unstable_cache(
  async ({ page = 1, pageSize = 12 }: { page?: number; pageSize?: number } = {}): Promise<Paginated<PublicPost>> => {
    const safePage = Math.max(1, Math.floor(page));
    const safeSize = Math.min(50, Math.max(1, Math.floor(pageSize)));
    const from = (safePage - 1) * safeSize;

    const { data, error, count } = await createSupabaseAnonClient()
      .from('posts')
      .select(POST_SELECT, { count: 'exact' })
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .order('published_at', { ascending: false })
      .range(from, from + safeSize - 1);

    if (error) fail('getPublishedPosts', error.message);
    const total = count ?? 0;
    return {
      items: (data as unknown as PostRowWithRelations[]).map(toPublicPost),
      total,
      page: safePage,
      pageSize: safeSize,
      pageCount: Math.max(1, Math.ceil(total / safeSize)),
    };
  },
  ['public:getPublishedPosts'],
  { revalidate: POSTS_REVALIDATE_SECONDS, tags: [CACHE_TAGS.posts] },
);

export async function getPostBySlug(slug: string): Promise<PublicPost | null> {
  return unstable_cache(
    async () => {
      const { data, error } = await createSupabaseAnonClient()
        .from('posts')
        .select(POST_SELECT)
        .eq('slug', slug)
        .eq('status', 'published')
        .lte('published_at', nowIso())
        .maybeSingle();
      if (error) fail('getPostBySlug', error.message);
      return data ? toPublicPost(data as unknown as PostRowWithRelations) : null;
    },
    ['public:getPostBySlug', slug],
    { revalidate: POSTS_REVALIDATE_SECONDS, tags: [CACHE_TAGS.posts, CACHE_TAGS.post(slug)] },
  )();
}

/** Card data for /blog, the homepage preview and related posts: no article body. */
export type PostSummary = Pick<
  Tables<'posts'>,
  'id' | 'slug' | 'title' | 'excerpt' | 'featured_image_url' | 'featured_image_alt' | 'published_at' | 'updated_at' | 'read_time' | 'robots_index'
> & { author: Pick<Author, 'id' | 'name'> | null; categories: Pick<Category, 'id' | 'name' | 'slug'>[] };

const SUMMARY_SELECT =
  'id, slug, title, excerpt, featured_image_url, featured_image_alt, published_at, updated_at, read_time, robots_index, author:authors(id, name), post_categories(category:categories(id, name, slug))' as const;

type SummaryRow = Omit<PostSummary, 'categories'> & { post_categories: { category: PostSummary['categories'][number] | null }[] };

/**
 * Every live article, newest first (the blog has tens of posts, not thousands; /blog paginates
 * on the client so the page itself stays ISR). Capped at 500 as a safety net.
 */
export const getPostSummaries = unstable_cache(
  async (): Promise<PostSummary[]> => {
    const { data, error } = await createSupabaseAnonClient()
      .from('posts')
      .select(SUMMARY_SELECT)
      .eq('status', 'published')
      .lte('published_at', nowIso())
      .order('published_at', { ascending: false })
      .order('id')
      .limit(500);
    if (error) fail('getPostSummaries', error.message);
    return ((data ?? []) as unknown as SummaryRow[]).map(({ post_categories, ...post }) => ({
      ...post,
      categories: post_categories.map((pc) => pc.category).filter((c): c is PostSummary['categories'][number] => c !== null),
    }));
  },
  ['public:getPostSummaries'],
  { revalidate: POSTS_REVALIDATE_SECONDS, tags: [CACHE_TAGS.posts] },
);

/** All categories (for the /blog filter tabs), alphabetical. */
export const getPublicCategories = unstable_cache(
  async (): Promise<Pick<Category, 'id' | 'name' | 'slug'>[]> => {
    const { data, error } = await createSupabaseAnonClient().from('categories').select('id, name, slug').order('name');
    if (error) fail('getPublicCategories', error.message);
    return data ?? [];
  },
  ['public:getPublicCategories'],
  { revalidate: POSTS_REVALIDATE_SECONDS, tags: [CACHE_TAGS.posts] },
);

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

export const getPublishedCourses = unstable_cache(
  async (): Promise<PublicCourse[]> => {
    const { data, error } = await createSupabaseAnonClient()
      .from('courses')
      .select('*')
      .eq('status', 'published')
      .order('sort_order', { ascending: true })
      .order('title', { ascending: true });
    if (error) fail('getPublishedCourses', error.message);
    return data ?? [];
  },
  ['public:getPublishedCourses'],
  { revalidate: PUBLIC_REVALIDATE_SECONDS, tags: [CACHE_TAGS.courses] },
);

type CourseRowWithRelations = PublicCourse & {
  course_modules: Tables<'course_modules'>[];
  course_faqs: Tables<'course_faqs'>[];
  course_batches: Tables<'course_batches'>[];
  course_trainers: { position: number; trainer: Trainer | null }[];
};

export async function getCourseBySlug(slug: string): Promise<PublicCourseDetail | null> {
  return unstable_cache(
    async () => {
      const { data, error } = await createSupabaseAnonClient()
        .from('courses')
        .select('*, course_modules(*), course_faqs(*), course_batches(*), course_trainers(position, trainer:trainers(*))')
        .eq('slug', slug)
        .eq('status', 'published')
        .maybeSingle();
      if (error) fail('getCourseBySlug', error.message);
      if (!data) return null;

      const row = data as unknown as CourseRowWithRelations;
      const today = todayIso();
      const { course_modules, course_faqs, course_batches, course_trainers, ...course } = row;
      return {
        ...course,
        modules: [...course_modules].sort((a, b) => a.position - b.position),
        faqs: [...course_faqs].sort((a, b) => a.position - b.position),
        batches: course_batches
          .filter((b) => (b.end_date ?? b.start_date) >= today)
          .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.position - b.position),
        trainers: course_trainers
          .filter((ct): ct is { position: number; trainer: Trainer } => ct.trainer !== null)
          .sort((a, b) => a.position - b.position)
          .map((ct) => ({ ...ct.trainer, position: ct.position })),
      };
    },
    ['public:getCourseBySlug', slug],
    { revalidate: PUBLIC_REVALIDATE_SECONDS, tags: [CACHE_TAGS.courses, CACHE_TAGS.course(slug)] },
  )();
}

// ---------------------------------------------------------------------------
// Redirects (B-14)
// ---------------------------------------------------------------------------

/**
 * Current slug for an old slug, only when the target is publicly live; otherwise null.
 * resolve_slug_redirect is executable by service_role only (migration 0400), so this server-only
 * read uses the service-role client. The function itself only ever returns a live slug.
 */
export async function resolveSlugRedirect(entityType: 'post' | 'course', oldSlug: string): Promise<string | null> {
  return unstable_cache(
    async () => {
      const { data, error } = await createSupabaseAdminClient().rpc('resolve_slug_redirect', {
        p_entity_type: entityType,
        p_slug: oldSlug,
      });
      if (error) fail('resolveSlugRedirect', error.message);
      return typeof data === 'string' && data !== oldSlug ? data : null;
    },
    ['public:resolveSlugRedirect', entityType, oldSlug],
    { revalidate: POSTS_REVALIDATE_SECONDS, tags: [CACHE_TAGS.redirects] },
  )();
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** Validated settings. Unknown or invalid keys are dropped rather than trusted. */
export const getSettings = unstable_cache(
  async (): Promise<Partial<SettingsValues>> => {
    const { data, error } = await createSupabaseAnonClient()
      .from('site_settings')
      .select('key, value')
      .in('key', SETTINGS_KEYS);
    if (error) fail('getSettings', error.message);

    const out: Partial<Record<string, unknown>> = {};
    for (const row of data ?? []) {
      if (!isSettingsKey(row.key)) continue;
      const parsed = settingsSchemas[row.key].safeParse(row.value);
      if (parsed.success) out[row.key] = parsed.data;
    }
    return out as Partial<SettingsValues>;
  },
  ['public:getSettings'],
  { revalidate: PUBLIC_REVALIDATE_SECONDS, tags: [CACHE_TAGS.settings] },
);
