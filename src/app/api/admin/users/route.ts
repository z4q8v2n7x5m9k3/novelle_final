import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { ADMIN_ONLY, ROLES } from '@/lib/auth/roles';
import { inviteStaff, listStaff, UserAdminError } from '@/lib/admin/users';
import { jsonError, readJson, serverError } from '@/lib/api/json';

/** A-01, A-07: staff list and invitations. Admins only (401 signed out, 403 editors / pending MFA). */

export async function GET() {
  const auth = await requireRole(ADMIN_ONLY);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ users: await listStaff() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof UserAdminError) return jsonError(err.status, err.message, err.code);
    return serverError(err);
  }
}

const inviteSchema = z.object({
  email: z.email('Enter a valid email address.').max(320),
  fullName: z.string().trim().min(1, 'Enter a name.').max(120),
  role: z.enum(ROLES),
});

export async function POST(req: NextRequest) {
  const auth = await requireRole(ADMIN_ONLY);
  if (!auth.ok) return auth.response;
  const body = await readJson(req, inviteSchema);
  if (!body.ok) return body.response;
  try {
    return NextResponse.json({ user: await inviteStaff(body.data) }, { status: 201 });
  } catch (err) {
    if (err instanceof UserAdminError) return jsonError(err.status, err.message, err.code);
    return serverError(err);
  }
}
