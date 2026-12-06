import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/admin/ui';
import { CourseEditor } from '@/components/admin/courses/CourseEditor';
import { requireAdminPage } from '@/lib/auth/session';
import { COURSE_LIMIT_MESSAGE, courseCategories, getCourseForEdit } from '@/lib/admin/courses';
import { listTrainers } from '@/lib/admin/trainers';
import { siteUrl } from '@/lib/seo/post';

export const metadata: Metadata = { title: 'Edit course' };

export default async function EditCoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session } = await requireAdminPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [course, trainers, categories] = await Promise.all([
    getCourseForEdit(session.supabase, id),
    listTrainers(session.supabase).catch(() => []),
    courseCategories(session.supabase),
  ]);
  if (!course) notFound();
  return (
    <>
      <PageHeader title="Edit course" description={<Link href="/admin/courses">← All courses</Link>} />
      <CourseEditor
        key={course.updated_at}
        course={course}
        trainers={trainers}
        categories={categories}
        siteUrl={siteUrl()}
        limitMessage={COURSE_LIMIT_MESSAGE}
        justCreated={sp.created === '1'}
      />
    </>
  );
}
