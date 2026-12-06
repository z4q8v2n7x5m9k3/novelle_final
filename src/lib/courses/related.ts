/**
 * Related courses on a course page: other published courses, same category first, then the rest,
 * each group in listing order (sort_order). Up to `limit` (3).
 */
export type RelatedCandidate = { slug: string; category: string | null; sort_order: number };

export function relatedCourses<T extends RelatedCandidate>(current: RelatedCandidate, all: readonly T[], limit = 3): T[] {
  const others = all.filter((c) => c.slug !== current.slug).sort((a, b) => a.sort_order - b.sort_order);
  const same = current.category ? others.filter((c) => c.category === current.category) : [];
  const rest = others.filter((c) => !same.includes(c));
  return [...same, ...rest].slice(0, limit);
}

/**
 * Category tabs of the /courses listing, in order of first appearance in listing order. This
 * reproduces the pre-CMS tab order (Facial, Body, Foundations, Beauty) from the data.
 */
export function categoriesInOrder(courses: readonly { category: string | null }[]): string[] {
  const seen: string[] = [];
  for (const c of courses) if (c.category && !seen.includes(c.category)) seen.push(c.category);
  return seen;
}
