import { draftMode } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError } from '@/lib/api/json';

/**
 * Staff preview (B-04, C-09): /api/admin/preview?type=post|course&id=… turns on Draft Mode for
 * this browser and opens the article or course page, which then shows drafts (and scheduled posts)
 * to signed-in staff only (it re-checks the role), labelled "Preview — not public" and noindex.
 */
export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id') ?? '';
  const type = sp.get('type');
  if ((type !== 'post' && type !== 'course') || !/^[0-9a-f-]{36}$/i.test(id)) {
    return jsonError(400, 'Use ?type=post|course&id=<id>.', 'VALIDATION');
  }
  const table = type === 'post' ? 'posts' : 'courses';
  const { data, error } = await auth.session.supabase.from(table).select('slug').eq('id', id).maybeSingle();
  if (error) return jsonError(502, `Could not load the ${type}.`, 'FAILED');
  if (!data) return jsonError(404, `That ${type} no longer exists.`, 'NOT_FOUND');
  (await draftMode()).enable();
  redirect(type === 'post' ? `/blog/${data.slug}` : `/courses/${data.slug}`);
}
