import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonOk, readJson } from '@/lib/api/json';
import { publishedSlugs, reorderCourses } from '@/lib/admin/courses';
import { courseErrorResponse } from '@/lib/admin/course-routes';
import { revalidateCourses } from '@/lib/admin/revalidate';

/** C-04: save the whole listing order atomically. Body: { ids: [every course id, new order] }. */
const schema = z.object({ ids: z.array(z.uuid()).min(1).max(500) });

export async function POST(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const body = await readJson(req, schema);
  if (!body.ok) return body.response;
  try {
    await reorderCourses(auth.session.supabase, body.data.ids);
    revalidateCourses(await publishedSlugs(auth.session.supabase));
    return jsonOk({ ok: true });
  } catch (err) {
    return courseErrorResponse(err);
  }
}
