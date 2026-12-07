import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk, readJson, serverError } from '@/lib/api/json';
import { trainerInputSchema } from '@/lib/validation/trainer';
import { TrainerError, deleteTrainer, updateTrainer } from '@/lib/admin/trainers';
import { revalidateCourses } from '@/lib/admin/revalidate';

/** C-05: edit and delete (detaches from its courses). Staff only. */

type Ctx = { params: Promise<{ id: string }> };

function fail(err: unknown) {
  if (err instanceof TrainerError) return jsonError(err.status, err.message, err.code, err.fieldErrors ? { fieldErrors: err.fieldErrors } : undefined);
  return serverError(err);
}

async function idFrom(ctx: Ctx): Promise<string | null> {
  const parsed = z.uuid().safeParse((await ctx.params).id);
  return parsed.success ? parsed.data : null;
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await idFrom(ctx);
  if (!id) return jsonError(404, 'That trainer no longer exists.', 'NOT_FOUND');
  const body = await readJson(req, trainerInputSchema);
  if (!body.ok) return body.response;
  try {
    const item = await updateTrainer(auth.session.supabase, id, body.data);
    revalidateCourses(item.courses.map((c) => c.slug));
    return jsonOk({ item });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await idFrom(ctx);
  if (!id) return jsonError(404, 'That trainer no longer exists.', 'NOT_FOUND');
  try {
    revalidateCourses(await deleteTrainer(auth.session.supabase, id));
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return fail(err);
  }
}
