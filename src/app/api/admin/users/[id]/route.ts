import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { ADMIN_ONLY, ROLES } from '@/lib/auth/roles';
import { changeRole, removeStaff, resetMfa, setActive, UserAdminError } from '@/lib/admin/users';
import { jsonError, readJson, serverError } from '@/lib/api/json';

/** A-01, A-07: change role, deactivate/reactivate, reset 2FA, remove. Admins only. */

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('role'), role: z.enum(ROLES) }),
  z.object({ action: z.literal('deactivate') }),
  z.object({ action: z.literal('reactivate') }),
  z.object({ action: z.literal('reset-mfa') }),
]);

function fail(err: unknown) {
  if (err instanceof UserAdminError) return jsonError(err.status, err.message, err.code);
  return serverError(err);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireRole(ADMIN_ONLY);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return jsonError(404, 'That user no longer exists.', 'NOT_FOUND');
  const body = await readJson(req, patchSchema);
  if (!body.ok) return body.response;

  try {
    const actorId = auth.session.user.id;
    const user =
      body.data.action === 'role'
        ? await changeRole(id, body.data.role)
        : body.data.action === 'reset-mfa'
          ? await resetMfa(id)
          : await setActive(id, body.data.action === 'reactivate', actorId);
    return NextResponse.json({ user });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireRole(ADMIN_ONLY);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return jsonError(404, 'That user no longer exists.', 'NOT_FOUND');
  try {
    await removeStaff(id, auth.session.user.id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return fail(err);
  }
}
