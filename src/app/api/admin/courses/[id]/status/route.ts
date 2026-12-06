import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk } from '@/lib/api/json';
import { setCourseStatus } from '@/lib/admin/courses';
import { courseErrorResponse, courseId, expectedFrom, notFound, readCourseBody } from '@/lib/admin/course-routes';
import { revalidateCourses } from '@/lib/admin/revalidate';

/** Publish / unpublish from the list (C-11 cap → 409 COURSE_LIMIT). Body: { status, expected_updated_at }. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await courseId(ctx);
  if (!id) return notFound();
  const body = await readCourseBody(req);
  if (!body.ok) return body.response;
  const status = body.data.status;
  if (status !== 'draft' && status !== 'published') {
    return jsonError(400, 'Status must be draft or published.', 'VALIDATION', { fieldErrors: { status: 'Status must be draft or published.' } });
  }
  try {
    const saved = await setCourseStatus(auth.session.supabase, id, status, expectedFrom(body.data));
    revalidateCourses([saved.slug]);
    return jsonOk({ course: saved });
  } catch (err) {
    return courseErrorResponse(err);
  }
}
