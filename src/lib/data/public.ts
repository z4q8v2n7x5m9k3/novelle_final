import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import type { Tables } from '@/types/database';
import { createSupabaseAnonClient } from '@/lib/supabase/anon';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { dubaiToday, upcomingBatches } from '@/lib/courses/batches';
import { DEFAULT_SETTINGS } from '@/lib/settings/defaults';
import { SETTINGS_KEYS, isSettingsKey, settingsSchemas, type SettingsValues } from '@/lib/validation/settings';

/**
 * Cached reads for public pages. Every query runs with the anon key, so RLS guarantees only
 * live content is returned; the explicit status/date filters are a second guard.
 *
 * Freshness:
 *  - Blog reads are NOT wrapped in unstable_cache. They run only inside ISR pages (revalidate = 60),
 *    so the page cache is the one cache layer. Stacking a second stale-while-revalidate layer made
 *    every page regeneration read the previous regeneration's data, which delayed scheduled posts
 *    by several minutes in production (DECISIONS #65). React cache() dedupes within one render.
 *    Admin writes call revalidatePath / revalidateTag for immediate updates (src/lib/admin/revalidate.ts).
 *  - Course reads follow the same rule since P4. Settings keep unstable_cache (tagged `settings`):
 *    the root layout reads them on every page, and every settings save expires the tag (P5).
 */
export const PUBLIC_REVALIDATE_SECONDS = 300;
/** Blog pages regenerate at least every 60 s, so a scheduled post is public within about a minute (B-05). */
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
function fail(context: string, message: string): never {
  throw new Error(`[data/public] ${context}: ${message}`);
}

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

export const getPublishedPosts = cache(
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
);

export const getPostBySlug = cache(async (slug: string): Promise<PublicPost | null> => {
  const { data, error } = await createSupabaseAnonClient()
    .from('posts')
    .select(POST_SELECT)
    .eq('slug', slug)
    .eq('status', 'published')
    .lte('published_at', nowIso())
    .maybeSingle();
  if (error) fail('getPostBySlug', error.message);
  return data ? toPublicPost(data as unknown as PostRowWithRelations) : null;
});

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
export const getPostSummaries = cache(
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
);

/** All categories (for the /blog filter tabs), alphabetical. */
export const getPublicCategories = cache(
  async (): Promise<Pick<Category, 'id' | 'name' | 'slug'>[]> => {
    const { data, error } = await createSupabaseAnonClient().from('categories').select('id, name, slug').order('name');
    if (error) fail('getPublicCategories', error.message);
    return data ?? [];
  },
);

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

/**
 * Published courses in listing order (C-10, C-12). Same single-cache-layer rule as the blog
 * (DECISIONS #65): no unstable_cache; the ISR pages that call this are the cache, and admin
 * writes revalidate them (src/lib/admin/revalidate.ts). React cache() dedupes within a render.
 */
export const getPublishedCourses = cache(async (): Promise<PublicCourse[]> => {
  const { data, error } = await createSupabaseAnonClient()
    .from('courses')
    .select('*')
    .eq('status', 'published')
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true });
  if (error) fail('getPublishedCourses', error.message);
  return data ?? [];
});

/** Slug + title of every published course, for the enquiry forms' course field (C-08). */
export const getCourseOptions = cache(async (): Promise<{ slug: string; title: string }[]> => {
  const { data, error } = await createSupabaseAnonClient()
    .from('courses')
    .select('slug, title')
    .eq('status', 'published')
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true });
  if (error) fail('getCourseOptions', error.message);
  return data ?? [];
});

type CourseRowWithRelations = PublicCourse & {
  course_modules: Tables<'course_modules'>[];
  course_faqs: Tables<'course_faqs'>[];
  course_batches: Tables<'course_batches'>[];
  course_trainers: { position: number; trainer: Trainer | null }[];
};

export const COURSE_DETAIL_SELECT =
  '*, course_modules(*), course_faqs(*), course_batches(*), course_trainers(position, trainer:trainers(*))' as const;

/**
 * Orders children by position and keeps only batches that have not ended (Dubai calendar, C-04).
 * Shared with the staff preview so drafts render exactly like live pages.
 */
export function shapeCourseDetail(data: unknown, today: string = dubaiToday()): PublicCourseDetail {
  const row = data as CourseRowWithRelations;
  const { course_modules, course_faqs, course_batches, course_trainers, ...course } = row;
  return {
    ...course,
    modules: [...course_modules].sort((a, b) => a.position - b.position),
    faqs: [...course_faqs].sort((a, b) => a.position - b.position),
    batches: upcomingBatches(course_batches, today),
    trainers: course_trainers
      .filter((ct): ct is { position: number; trainer: Trainer } => ct.trainer !== null)
      .sort((a, b) => a.position - b.position)
      .map((ct) => ({ ...ct.trainer, position: ct.position })),
  };
}

/** One published course with its modules, FAQs, upcoming batches and trainers (C-01..C-07). */
export const getCourseBySlug = cache(async (slug: string): Promise<PublicCourseDetail | null> => {
  const { data, error } = await createSupabaseAnonClient()
    .from('courses')
    .select(COURSE_DETAIL_SELECT)
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  if (error) fail('getCourseBySlug', error.message);
  return data ? shapeCourseDetail(data) : null;
});

// ---------------------------------------------------------------------------
// Redirects (B-14)
// ---------------------------------------------------------------------------

/**
 * Current slug for an old slug, only when the target is publicly live; otherwise null.
 * resolve_slug_redirect is executable by service_role only (migration 0400), so this server-only
 * read uses the service-role client. The function itself only ever returns a live slug.
 */
export const resolveSlugRedirect = cache(async (entityType: 'post' | 'course', oldSlug: string): Promise<string | null> => {
  // Runs only when a slug is not live; the resulting page (redirect or 404) is ISR-cached.
  const { data, error } = await createSupabaseAdminClient().rpc('resolve_slug_redirect', {
    p_entity_type: entityType,
    p_slug: oldSlug,
  });
  if (error) fail('resolveSlugRedirect', error.message);
  return typeof data === 'string' && data !== oldSlug ? data : null;
});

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

/**
 * Every setting, with the site's defaults filling any key that is missing or invalid, so a bad row
 * or an unreachable database never breaks a public page (P5). Settings saves expire the
 * `settings` tag and revalidate the whole layout (src/lib/admin/revalidate.ts).
 */
export const getSiteSettings = cache(async (): Promise<SettingsValues> => {
  try {
    return { ...DEFAULT_SETTINGS, ...(await getSettings()) };
  } catch {
    return DEFAULT_SETTINGS;
  }
});

/** updated_at per settings key, for the sitemap's lastmod (S-04). Uncached: the sitemap is ISR. */
export async function getSettingsUpdatedAt(): Promise<Partial<Record<string, string>>> {
  const { data, error } = await createSupabaseAnonClient().from('site_settings').select('key, updated_at').in('key', SETTINGS_KEYS);
  if (error) fail('getSettingsUpdatedAt', error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.updated_at]));
}
