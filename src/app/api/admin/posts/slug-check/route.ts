import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonOk } from '@/lib/api/json';
import { isSlugAvailable } from '@/lib/admin/posts';
import { postErrorResponse } from '@/lib/admin/post-routes';
import { slugSchema } from '@/lib/validation/common';

/** Live slug check for the editor (B-12): ?slug=…&id=<current post id>. Staff only. */
export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  const parsed = slugSchema.safeParse(sp.get('slug') ?? '');
  if (!parsed.success) return jsonOk({ available: false, valid: false, message: parsed.error.issues[0]?.message });
  try {
    const available = await isSlugAvailable(auth.session.supabase, parsed.data, sp.get('id'));
    return jsonOk({ available, valid: true, message: available ? null : 'Another post already uses this slug.' });
  } catch (err) {
    return postErrorResponse(err);
  }
}
