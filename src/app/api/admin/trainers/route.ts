import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk, readJson, serverError } from '@/lib/api/json';
import { trainerInputSchema } from '@/lib/validation/trainer';
import { TrainerError, createTrainer, listTrainers } from '@/lib/admin/trainers';

/** C-05: list trainers (with the courses that use them) and create. Staff only. */

function fail(err: unknown) {
  if (err instanceof TrainerError) return jsonError(err.status, err.message, err.code, err.fieldErrors ? { fieldErrors: err.fieldErrors } : undefined);
  return serverError(err);
}

export async function GET() {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  try {
    return jsonOk({ items: await listTrainers(auth.session.supabase) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const body = await readJson(req, trainerInputSchema);
  if (!body.ok) return body.response;
  try {
    return jsonOk({ item: await createTrainer(auth.session.supabase, body.data) }, 201);
  } catch (err) {
    return fail(err);
  }
}
