import { SLUG_PATTERN } from '@/lib/validation/patterns';

/**
 * Enquiry pre-selection (C-08): a course page links to the enquiry form with ?course=<slug>. The
 * form only accepts a value that matches a published course it lists, so a hand-edited URL can
 * never inject an arbitrary programme name.
 */
export type CourseOption = { slug: string; title: string };

export function parseCourseParam(search: string | URLSearchParams | null | undefined): string | null {
  if (!search) return null;
  const params = typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : search;
  const raw = params.get('course')?.trim().toLowerCase() ?? '';
  return raw && raw.length <= 120 && SLUG_PATTERN.test(raw) ? raw : null;
}

/** The option to pre-select, or null when the slug is missing or not a listed course. */
export function preselectedCourse(search: string | URLSearchParams | null | undefined, options: readonly CourseOption[]): CourseOption | null {
  const slug = parseCourseParam(search);
  return slug ? (options.find((o) => o.slug === slug) ?? null) : null;
}

/** Link from a course page to the enquiry form with this course selected. */
export function enquiryHref(slug: string): string {
  return `/contact?course=${encodeURIComponent(slug)}#enquiry-form`;
}
