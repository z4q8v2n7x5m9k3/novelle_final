import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonOk } from '@/lib/api/json';
import { listPostsAdmin, preparePost, savePost, type PostListQuery } from '@/lib/admin/posts';
import { postErrorResponse, readBody, validation } from '@/lib/admin/post-routes';
import { revalidateBlog } from '@/lib/admin/revalidate';

/** B-01 create, admin list with filters. Staff only. */

export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  try {
    return jsonOk(
      await listPostsAdmin(auth.session.supabase, {
        q: sp.get('q') ?? '',
        state: (sp.get('state') ?? '') as PostListQuery['state'],
        category: sp.get('category') ?? '',
        author: sp.get('author') ?? '',
        sort: (sp.get('sort') ?? 'updated') as PostListQuery['sort'],
        dir: sp.get('dir') === 'asc' ? 'asc' : 'desc',
        page: Number(sp.get('page') ?? 1) || 1,
      }),
    );
  } catch (err) {
    return postErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const body = await readBody(req);
  if (!body.ok) return body.response;
  const prepared = preparePost(body.data.post);
  if (!prepared.ok) return validation(prepared.fieldErrors);
  try {
    const saved = await savePost(auth.session.supabase, null, null, prepared.data);
    revalidateBlog([saved.slug]);
    return jsonOk({ post: saved }, 201);
  } catch (err) {
    return postErrorResponse(err);
  }
}
