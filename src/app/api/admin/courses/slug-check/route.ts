import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonOk } from '@/lib/api/json';
import { isCourseSlugAvailable } from '@/lib/admin/courses';
import { courseErrorResponse } from '@/lib/admin/course-routes';
import { slugSchema } from '@/lib/validation/common';

/** Live slug check for the course editor: ?slug=…&id=<current course id>. Staff only. */
export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  const parsed = slugSchema.safeParse(sp.get('slug') ?? '');
  if (!parsed.success) return jsonOk({ available: false, valid: false, message: parsed.error.issues[0]?.message });
  try {
    const available = await isCourseSlugAvailable(auth.session.supabase, parsed.data, sp.get('id'));
    return jsonOk({ available, valid: true, message: available ? null : 'Another course already uses this slug.' });
  } catch (err) {
    return courseErrorResponse(err);
  }
}
