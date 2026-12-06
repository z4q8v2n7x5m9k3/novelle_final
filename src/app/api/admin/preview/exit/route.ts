import { draftMode } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { SLUG_PATTERN } from '@/lib/validation/common';

/** Leaves preview mode and returns to the public article (or the blog list). Staff only. */
export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  (await draftMode()).disable();
  const slug = req.nextUrl.searchParams.get('slug') ?? '';
  redirect(SLUG_PATTERN.test(slug) ? `/blog/${slug}` : '/admin/blog');
}
