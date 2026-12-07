import type { Metadata } from 'next';
import Link from 'next/link';
import { NewEditorTitle } from '@/components/admin/EditorTitle';
import { PageHeader } from '@/components/admin/ui';
import { CourseEditor } from '@/components/admin/courses/CourseEditor';
import { requireAdminPage } from '@/lib/auth/session';
import { COURSE_LIMIT_MESSAGE, courseCategories } from '@/lib/admin/courses';
import { listTrainers } from '@/lib/admin/trainers';
import { siteUrl } from '@/lib/seo/post';

export const metadata: Metadata = { title: 'New course' };

export default async function NewCoursePage() {
  const { session } = await requireAdminPage();
  const [trainers, categories] = await Promise.all([listTrainers(session.supabase).catch(() => []), courseCategories(session.supabase)]);
  return (
    <>
      <PageHeader title={<NewEditorTitle noun="course" />} description={<Link href="/admin/courses">← All courses</Link>} />
      <CourseEditor course={null} trainers={trainers} categories={categories} siteUrl={siteUrl()} limitMessage={COURSE_LIMIT_MESSAGE} />
    </>
  );
}
