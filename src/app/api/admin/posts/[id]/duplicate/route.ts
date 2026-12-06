import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk } from '@/lib/api/json';
import { duplicatePost } from '@/lib/admin/posts';
import { postErrorResponse } from '@/lib/admin/post-routes';

/** "Duplicate as draft" from the blog list. Staff only. JSON content type required (CSRF). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return jsonError(415, 'Send JSON (Content-Type: application/json).', 'UNSUPPORTED_MEDIA_TYPE');
  }
  const id = (await ctx.params).id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(404, 'That post no longer exists.', 'NOT_FOUND');
  try {
    return jsonOk({ post: await duplicatePost(auth.session.supabase, id) }, 201);
  } catch (err) {
    return postErrorResponse(err);
  }
}
