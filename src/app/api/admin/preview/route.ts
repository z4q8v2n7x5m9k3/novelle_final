import { draftMode } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError } from '@/lib/api/json';

/**
 * Staff preview (B-04): /api/admin/preview?type=post&id=… turns on Draft Mode for this browser
 * and opens the article page, which then shows drafts and scheduled posts to signed-in staff
 * only (it re-checks the role), labelled "Preview — not public" and noindex.
 */
export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id') ?? '';
  if (sp.get('type') !== 'post' || !/^[0-9a-f-]{36}$/i.test(id)) {
    return jsonError(400, 'Use ?type=post&id=<post id>.', 'VALIDATION');
  }
  const { data, error } = await auth.session.supabase.from('posts').select('slug').eq('id', id).maybeSingle();
  if (error) return jsonError(502, 'Could not load the post.', 'FAILED');
  if (!data) return jsonError(404, 'That post no longer exists.', 'NOT_FOUND');
  (await draftMode()).enable();
  redirect(`/blog/${data.slug}`);
}
