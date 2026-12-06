import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonOk } from '@/lib/api/json';
import { duplicateCourse } from '@/lib/admin/courses';
import { courseErrorResponse, courseId, notFound, readCourseBody } from '@/lib/admin/course-routes';

/** "Duplicate as draft" from the course list. Staff only. Drafts are not public: no revalidate. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const body = await readCourseBody(req);
  if (!body.ok) return body.response;
  const id = await courseId(ctx);
  if (!id) return notFound();
  try {
    return jsonOk({ course: await duplicateCourse(auth.session.supabase, id) }, 201);
  } catch (err) {
    return courseErrorResponse(err);
  }
}
