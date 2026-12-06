import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk } from '@/lib/api/json';
import { deletePost, getPostForEdit, preparePost, savePost } from '@/lib/admin/posts';
import { postErrorResponse, readBody, validation } from '@/lib/admin/post-routes';
import { revalidateBlog } from '@/lib/admin/revalidate';

/** B-02 edit (409 when stale), B-03 delete. Staff only. */

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  try {
    const post = await getPostForEdit(auth.session.supabase, (await ctx.params).id);
    if (!post) return jsonError(404, 'That post no longer exists.', 'NOT_FOUND');
    return jsonOk({ post });
  } catch (err) {
    return postErrorResponse(err);
  }
}

/**
 * Body: { post, expected_updated_at }. expected_updated_at is the value the editor loaded; when
 * the row changed since, the answer is 409 STALE. Sending { overwrite: true } is not supported:
 * the client "Overwrite" re-sends with the current updated_at it fetched after the conflict.
 */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = (await ctx.params).id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(404, 'That post no longer exists.', 'NOT_FOUND');
  const body = await readBody(req);
  if (!body.ok) return body.response;
  if (!body.data.expected_updated_at) {
    return jsonError(400, 'Reload the post before saving.', 'VALIDATION', { fieldErrors: { expected_updated_at: 'Missing the loaded version.' } });
  }
  const prepared = preparePost(body.data.post);
  if (!prepared.ok) return validation(prepared.fieldErrors);
  try {
    const saved = await savePost(auth.session.supabase, id, body.data.expected_updated_at, prepared.data);
    revalidateBlog([saved.slug, saved.previousSlug]);
    return jsonOk({ post: saved });
  } catch (err) {
    return postErrorResponse(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = (await ctx.params).id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(404, 'That post no longer exists.', 'NOT_FOUND');
  try {
    const slug = await deletePost(auth.session.supabase, id);
    revalidateBlog([slug]);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return postErrorResponse(err);
  }
}
