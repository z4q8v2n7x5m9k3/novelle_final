import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonOk } from '@/lib/api/json';
import { listCoursesAdmin, prepareCourse, saveCourse } from '@/lib/admin/courses';
import { courseErrorResponse, courseValidation, readCourseBody } from '@/lib/admin/course-routes';
import { revalidateCourses } from '@/lib/admin/revalidate';

/** C-02 create, C-03 admin list (all courses in listing order). Staff only. */

export async function GET() {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  try {
    return jsonOk(await listCoursesAdmin(auth.session.supabase));
  } catch (err) {
    return courseErrorResponse(err);
  }
}

/** Body: { course: {...editor fields} }. */
export async function POST(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const body = await readCourseBody(req);
  if (!body.ok) return body.response;
  const prepared = prepareCourse(body.data.course ?? {});
  if (!prepared.ok) return courseValidation(prepared.fieldErrors);
  try {
    const saved = await saveCourse(auth.session.supabase, null, null, prepared.data);
    revalidateCourses([saved.slug]);
    return jsonOk({ course: saved }, 201);
  } catch (err) {
    return courseErrorResponse(err);
  }
}
