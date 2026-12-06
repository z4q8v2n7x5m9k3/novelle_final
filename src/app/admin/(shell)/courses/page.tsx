import type { Metadata } from 'next';
import { Alert, ButtonLink, PageHeader } from '@/components/admin/ui';
import { Icon } from '@/components/admin/icons';
import { CourseList } from '@/components/admin/courses/CourseList';
import { requireAdminPage } from '@/lib/auth/session';
import { COURSE_LIMIT_MESSAGE, CourseError, listCoursesAdmin, type CourseList as CourseListData } from '@/lib/admin/courses';
import { MAX_PUBLISHED_COURSES } from '@/lib/validation/course';

export const metadata: Metadata = { title: 'Courses' };

export default async function CoursesPage() {
  const { session } = await requireAdminPage();
  let data: CourseListData | null = null;
  let loadError: string | null = null;
  try {
    data = await listCoursesAdmin(session.supabase);
  } catch (err) {
    if (!(err instanceof CourseError)) throw err;
    loadError = err.message;
  }
  // Remount the list when the server data changes (after router.refresh()).
  const version = data ? data.all.map((r) => `${r.id}:${r.updated_at}:${r.sort_order}:${r.status}`).join('|') : '';
  return (
    <>
      <PageHeader
        title="Courses"
        description="The courses on the website, in the order they appear."
        actions={
          <ButtonLink href="/admin/courses/new">
            <Icon name="plus" size={16} />
            New course
          </ButtonLink>
        }
      />
      {loadError || !data ? (
        <Alert tone="error">{loadError ?? 'Could not load courses.'}</Alert>
      ) : (
        <CourseList
          key={version}
          initialRows={data.all}
          publishedCount={data.publishedCount}
          max={MAX_PUBLISHED_COURSES}
          categories={data.categories}
          limitMessage={COURSE_LIMIT_MESSAGE}
        />
      )}
    </>
  );
}
