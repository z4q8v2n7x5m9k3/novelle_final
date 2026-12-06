import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk } from '@/lib/api/json';
import { deleteCourse, getCourseForEdit, prepareCourse, saveCourse } from '@/lib/admin/courses';
import { courseErrorResponse, courseId, courseValidation, expectedFrom, notFound, readCourseBody } from '@/lib/admin/course-routes';
import { revalidateCourses } from '@/lib/admin/revalidate';

/** C-02 edit (409 when stale), delete. Staff only. */

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await courseId(ctx);
  if (!id) return notFound();
  try {
    const course = await getCourseForEdit(auth.session.supabase, id);
    return course ? jsonOk({ course }) : notFound();
  } catch (err) {
    return courseErrorResponse(err);
  }
}

/** Body: { course, expected_updated_at } (the updated_at the editor loaded; stale → 409). */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await courseId(ctx);
  if (!id) return notFound();
  const body = await readCourseBody(req);
  if (!body.ok) return body.response;
  const expected = expectedFrom(body.data);
  if (!expected) {
    return jsonError(400, 'Reload the course before saving.', 'VALIDATION', { fieldErrors: { expected_updated_at: 'Missing the loaded version.' } });
  }
  const prepared = prepareCourse(body.data.course ?? {});
  if (!prepared.ok) return courseValidation(prepared.fieldErrors);
  try {
    const saved = await saveCourse(auth.session.supabase, id, expected, prepared.data);
    revalidateCourses([saved.slug, saved.previousSlug]);
    return jsonOk({ course: saved });
  } catch (err) {
    return courseErrorResponse(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const id = await courseId(ctx);
  if (!id) return notFound();
  try {
    revalidateCourses([await deleteCourse(auth.session.supabase, id)]);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return courseErrorResponse(err);
  }
}
