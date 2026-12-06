import { draftMode } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { SLUG_PATTERN } from '@/lib/validation/common';

/** Leaves preview mode and returns to the public article or course (or the admin list). Staff only. */
export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  (await draftMode()).disable();
  const slug = req.nextUrl.searchParams.get('slug') ?? '';
  const course = req.nextUrl.searchParams.get('type') === 'course';
  if (!SLUG_PATTERN.test(slug)) redirect(course ? '/admin/courses' : '/admin/blog');
  redirect(course ? `/courses/${slug}` : `/blog/${slug}`);
}
