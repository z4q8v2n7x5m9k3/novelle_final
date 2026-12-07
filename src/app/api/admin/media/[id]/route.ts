import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk, readJson, serverError } from '@/lib/api/json';
import { MediaError, deleteMedia, mediaUsage, updateMediaAlt } from '@/lib/admin/media';

/** M-04: edit alt text, list usage, delete (blocked while the image is used). Staff only. */

type Ctx = { params: Promise<{ id: string }> };
const idSchema = z.uuid();
const altSchema = z.object({ alt: z.string().trim().max(300, 'Keep alt text under 300 characters').nullable() });

async function idFrom(ctx: Ctx) {
  const parsed = idSchema.safeParse((await ctx.params).id);
  return parsed.success ? parsed.data : null;
}

function fail(err: unknown) {
  if (err instanceof MediaError) return jsonError(err.status, err.message, err.code, err.usage ? { usage: err.usage } : undefined);
  return serverError(err);
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await idFrom(ctx);
  if (!id) return jsonError(404, 'That image no longer exists.', 'NOT_FOUND');
  const { data, error } = await auth.session.supabase.from('media_assets').select('public_url').eq('id', id).maybeSingle();
  if (error) return jsonError(502, 'Could not load that image.', 'FAILED');
  if (!data) return jsonError(404, 'That image no longer exists.', 'NOT_FOUND');
  try {
    return jsonOk({ usage: await mediaUsage(auth.session.supabase, data.public_url) });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await idFrom(ctx);
  if (!id) return jsonError(404, 'That image no longer exists.', 'NOT_FOUND');
  const body = await readJson(req, altSchema);
  if (!body.ok) return body.response;
  try {
    return jsonOk(await updateMediaAlt(auth.session.supabase, id, body.data.alt || null));
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await idFrom(ctx);
  if (!id) return jsonError(404, 'That image no longer exists.', 'NOT_FOUND');
  try {
    await deleteMedia(auth.session.supabase, id);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return fail(err);
  }
}
