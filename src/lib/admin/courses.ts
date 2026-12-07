import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables } from '@/types/database';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { fieldErrorsFrom } from '@/lib/api/json';
import { courseInputSchema, MAX_PUBLISHED_COURSES, type CourseInput } from '@/lib/validation/course';
import { SLUG_MAX, slugify } from '@/lib/validation/common';
import { nextBatch } from '@/lib/courses/batches';
import { checkRichHtml } from './rich-html';

/**
 * Course admin data (C-02..C-11, C-13). Callers must have passed requireRole(STAFF); queries use
 * the signed-in staff client so RLS applies as a second guard. Writes go through save_course():
 * course + modules + FAQs + batches + trainer links in one transaction, with the updated_at
 * concurrency check under a row lock and the 16-course cap enforced by the database trigger.
 */

type Db = SupabaseClient<Database>;

export const COURSE_PAGE_SIZE = 50;
export const COURSE_STATUSES = ['draft', 'published'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

/** Shown whenever the cap stops a publish (C-11). Plain words, never the raw database error. */
export const COURSE_LIMIT_MESSAGE = `You already have ${MAX_PUBLISHED_COURSES} published courses, the maximum. Unpublish another course first, then publish this one.`;

export class CourseError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'STALE' | 'SLUG_TAKEN' | 'VALIDATION' | 'COURSE_LIMIT' | 'FAILED',
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string | null | undefined): v is string => Boolean(v && UUID.test(v));

/** Display names for "last updated by" (profiles are admin-readable only under RLS). */
async function staffNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0 || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new Map();
  const { data } = await createSupabaseAdminClient().from('profiles').select('id, full_name, email').in('id', unique);
  return new Map((data ?? []).map((p) => [p.id, p.full_name || p.email || 'Staff']));
}

export type CourseListRow = {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  status: CourseStatus;
  sort_order: number;
  updated_at: string;
  updatedBy: string | null;
  nextBatch: string | null;
};

export type CourseListQuery = { q?: string; status?: CourseStatus | ''; category?: string };

export type CourseList = {
  /** Every course in listing order (the reorder list needs all of them). */
  all: CourseListRow[];
  publishedCount: number;
  categories: string[];
};

/** All courses in sort order with their next batch. Filtering happens in the UI (≤ ~50 rows). */
export async function listCoursesAdmin(db: Db): Promise<CourseList> {
  const { data, error } = await db
    .from('courses')
    .select('id, title, slug, category, status, sort_order, updated_at, updated_by, course_batches(start_date, end_date)')
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true });
  if (error) throw new CourseError('FAILED', 'Could not load courses.', 502);
  type Row = Pick<Tables<'courses'>, 'id' | 'title' | 'slug' | 'category' | 'status' | 'sort_order' | 'updated_at' | 'updated_by'> & {
    course_batches: { start_date: string; end_date: string | null }[];
  };
  const rows = (data ?? []) as unknown as Row[];
  const names = await staffNames(rows.map((r) => r.updated_by).filter((v): v is string => Boolean(v)));
  const all: CourseListRow[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    category: r.category,
    status: r.status === 'published' ? 'published' : 'draft',
    sort_order: r.sort_order,
    updated_at: r.updated_at,
    updatedBy: r.updated_by ? (names.get(r.updated_by) ?? null) : null,
    nextBatch: nextBatch(r.course_batches)?.start_date ?? null,
  }));
  const categories = [...new Set(all.map((c) => c.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b));
  return { all, publishedCount: all.filter((c) => c.status === 'published').length, categories };
}

export async function publishedCourseCount(db: Db): Promise<number> {
  const { count, error } = await db.from('courses').select('id', { count: 'exact', head: true }).eq('status', 'published');
  if (error) throw new CourseError('FAILED', 'Could not count published courses.', 502);
  return count ?? 0;
}

export type EditableCourse = Tables<'courses'> & {
  modules: { title: string; description_html: string }[];
  faqs: { question: string; answer_html: string }[];
  batches: { label: string; start_date: string; end_date: string | null; schedule_note: string | null }[];
  trainer_ids: string[];
};

export async function getCourseForEdit(db: Db, id: string): Promise<EditableCourse | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await db
    .from('courses')
    .select('*, course_modules(title, description_html, position), course_faqs(question, answer_html, position), course_batches(label, start_date, end_date, schedule_note, position), course_trainers(trainer_id, position)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new CourseError('FAILED', 'Could not load the course.', 502);
  if (!data) return null;
  type WithChildren = Tables<'courses'> & {
    course_modules: { title: string; description_html: string; position: number }[];
    course_faqs: { question: string; answer_html: string; position: number }[];
    course_batches: { label: string; start_date: string; end_date: string | null; schedule_note: string | null; position: number }[];
    course_trainers: { trainer_id: string; position: number }[];
  };
  const { course_modules, course_faqs, course_batches, course_trainers, ...course } = data as unknown as WithChildren;
  const byPos = <T extends { position: number }>(a: T, b: T) => a.position - b.position;
  return {
    ...course,
    modules: [...course_modules].sort(byPos).map(({ title, description_html }) => ({ title, description_html })),
    faqs: [...course_faqs].sort(byPos).map(({ question, answer_html }) => ({ question, answer_html })),
    batches: [...course_batches].sort(byPos).map(({ label, start_date, end_date, schedule_note }) => ({ label, start_date, end_date, schedule_note })),
    trainer_ids: [...course_trainers].sort(byPos).map((t) => t.trainer_id),
  };
}

/**
 * Validate + sanitise an editor payload (C-02..C-07, B-15). Field errors are keyed like the form,
 * e.g. "modules.2.description_html". Rich text images must come from the media library with alt.
 */
export function prepareCourse(raw: unknown): { ok: true; data: CourseInput } | { ok: false; fieldErrors: Record<string, string> } {
  const parsed = courseInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const input = parsed.data;
  const fieldErrors: Record<string, string> = {};

  const overview = checkRichHtml(input.overview_html, { label: 'Overview' });
  if (overview.error) fieldErrors.overview_html = overview.error;

  const modules = input.modules.map((m, i) => {
    const checked = checkRichHtml(m.description_html, { label: 'Description' });
    if (checked.error) fieldErrors[`modules.${i}.description_html`] = checked.error;
    return { ...m, description_html: checked.html };
  });
  const faqs = input.faqs.map((f, i) => {
    const checked = checkRichHtml(f.answer_html, { required: true, label: 'Answer' });
    if (checked.error) fieldErrors[`faqs.${i}.answer_html`] = checked.error;
    return { ...f, answer_html: checked.html };
  });
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  return {
    ok: true,
    data: {
      ...input,
      overview_html: overview.html,
      modules,
      faqs,
      published_at: input.status === 'published' && !input.published_at ? new Date().toISOString() : input.published_at,
    },
  };
}

function mapSaveError(error: { code?: string; message: string }): never {
  if (error.code === '23505') {
    const msg = 'Another course already uses this slug.';
    throw new CourseError('SLUG_TAKEN', msg, 400, { slug: msg });
  }
  if (error.message.includes('COURSE_LIMIT')) throw new CourseError('COURSE_LIMIT', COURSE_LIMIT_MESSAGE, 409);
  if (error.message.startsWith('STALE')) {
    throw new CourseError('STALE', 'This course was updated by someone else — reload or overwrite.', 409);
  }
  if (error.message.startsWith('NOT_FOUND')) throw new CourseError('NOT_FOUND', 'That course no longer exists.', 404);
  if (error.code === '23514' || error.code === '22P02' || error.code === '22007' || error.code === '22008') {
    throw new CourseError('VALIDATION', 'Some fields are not valid.', 400);
  }
  if (error.code === '23503') throw new CourseError('VALIDATION', 'A selected trainer no longer exists. Reload and pick again.', 400, { trainer_ids: 'A selected trainer no longer exists.' });
  throw new CourseError('FAILED', 'The course could not be saved.', 502);
}

export type SavedCourse = { id: string; slug: string; updated_at: string; status: string; published_at: string | null; previousSlug: string | null };

/** Create (id null) or update; `expectedUpdatedAt` is compared in SQL as loaded (microseconds). */
export async function saveCourse(db: Db, id: string | null, expectedUpdatedAt: string | null, input: CourseInput): Promise<SavedCourse> {
  let previousSlug: string | null = null;
  if (id) {
    const { data } = await db.from('courses').select('slug').eq('id', id).maybeSingle();
    previousSlug = data?.slug ?? null;
  }
  const { modules, faqs, batches, trainer_ids, sort_order: _sortOrder, ...course } = input;
  void _sortOrder; // listing order changes only through reorder_courses()
  const { data, error } = await db.rpc('save_course', {
    // The generated types mark these as non-null; SQL accepts null for "create".
    p_id: id as string,
    p_expected_updated_at: expectedUpdatedAt as string,
    p_course: course,
    p_modules: modules,
    p_faqs: faqs,
    p_batches: batches,
    p_trainer_ids: trainer_ids,
  });
  if (error) mapSaveError(error);
  const row = data?.[0];
  if (!row) throw new CourseError('FAILED', 'The course could not be saved.', 502);
  return { ...row, previousSlug };
}

/** Publish / unpublish from the list (keeps every other field; checks the loaded version). */
export async function setCourseStatus(db: Db, id: string, status: CourseStatus, expectedUpdatedAt: string | null): Promise<SavedCourse> {
  const current = await getCourseForEdit(db, id);
  if (!current) throw new CourseError('NOT_FOUND', 'That course no longer exists.', 404);
  const prepared = prepareCourse({ ...editableToInput(current), status, published_at: status === 'published' ? (current.published_at ?? null) : current.published_at });
  if (!prepared.ok) {
    throw new CourseError('VALIDATION', 'Open the course and fix the highlighted fields before publishing.', 400, prepared.fieldErrors);
  }
  return saveCourse(db, id, expectedUpdatedAt ?? current.updated_at, prepared.data);
}

export function editableToInput(c: EditableCourse): Record<string, unknown> {
  return {
    title: c.title,
    slug: c.slug,
    title_ar: c.title_ar,
    tagline: c.tagline,
    overview_html: c.overview_html,
    hero_image_url: c.hero_image_url,
    hero_image_alt: c.hero_image_alt,
    duration: c.duration,
    eligibility: c.eligibility,
    certification: c.certification,
    fees: c.fees,
    category: c.category,
    pill_label: c.pill_label,
    badge: c.badge,
    availability: c.availability,
    status: c.status,
    published_at: c.published_at,
    seo_title: c.seo_title,
    seo_description: c.seo_description,
    canonical_url: c.canonical_url,
    og_image_url: c.og_image_url,
    og_image_alt: c.og_image_alt,
    robots_index: c.robots_index,
    robots_follow: c.robots_follow,
    modules: c.modules,
    faqs: c.faqs,
    batches: c.batches,
    trainer_ids: c.trainer_ids,
  };
}

export async function deleteCourse(db: Db, id: string): Promise<string> {
  const { data, error } = await db.from('courses').delete().eq('id', id).select('slug');
  if (error) throw new CourseError('FAILED', 'The course could not be deleted.', 502);
  if (!data || data.length === 0) throw new CourseError('NOT_FOUND', 'That course no longer exists.', 404);
  return data[0].slug;
}

export async function isCourseSlugAvailable(db: Db, slug: string, excludeId: string | null): Promise<boolean> {
  let q = db.from('courses').select('id').eq('slug', slug);
  if (isUuid(excludeId)) q = q.neq('id', excludeId);
  const { data, error } = await q.limit(1);
  if (error) throw new CourseError('FAILED', 'Could not check the slug.', 502);
  return (data ?? []).length === 0;
}

async function freeSlug(db: Db, base: string): Promise<string> {
  const root = slugify(base).slice(0, SLUG_MAX - 8) || 'course';
  for (let n = 1; n < 50; n++) {
    const candidate = n === 1 ? `${root}-copy` : `${root}-copy-${n}`;
    if (await isCourseSlugAvailable(db, candidate, null)) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/** "Duplicate as draft": same content and children, new slug, never published, end of list. */
export async function duplicateCourse(db: Db, id: string): Promise<SavedCourse> {
  const source = await getCourseForEdit(db, id);
  if (!source) throw new CourseError('NOT_FOUND', 'That course no longer exists.', 404);
  const prepared = prepareCourse({
    ...editableToInput(source),
    title: `Copy of ${source.title}`.slice(0, 200),
    slug: await freeSlug(db, source.slug),
    status: 'draft',
    published_at: null,
    canonical_url: null,
  });
  if (!prepared.ok) throw new CourseError('VALIDATION', 'The course could not be copied: fix it first.', 400, prepared.fieldErrors);
  return saveCourse(db, null, null, prepared.data);
}

export async function reorderCourses(db: Db, ids: string[]): Promise<void> {
  const { error } = await db.rpc('reorder_courses', { p_ids: ids });
  if (error) {
    if (error.message.startsWith('STALE')) throw new CourseError('STALE', 'The course list changed in the meantime. Reload and try again.', 409);
    throw new CourseError('FAILED', 'The new order could not be saved.', 502);
  }
}

/** Slugs of every published course (for revalidating all course pages after a reorder). */
export async function publishedSlugs(db: Db): Promise<string[]> {
  const { data } = await db.from('courses').select('slug').eq('status', 'published');
  return (data ?? []).map((r) => r.slug);
}

/** Distinct categories in use, for the editor's category select. */
export async function courseCategories(db: Db): Promise<string[]> {
  const { data } = await db.from('courses').select('category').not('category', 'is', null);
  return [...new Set((data ?? []).map((r) => r.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b));
}
