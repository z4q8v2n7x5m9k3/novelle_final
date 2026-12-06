import { CoursesListing } from '@/components/course/CoursesListing';
import { getPublishedCourses } from '@/lib/data/public';
import { toCardData } from '@/lib/courses/card';

/** /courses (C-12): published courses from the database, in listing order. ISR 60 s + on-write revalidation. */
export const revalidate = 60;

export default async function CoursesPage() {
  const courses = await getPublishedCourses();
  return <CoursesListing courses={courses.map(toCardData)} />;
}
