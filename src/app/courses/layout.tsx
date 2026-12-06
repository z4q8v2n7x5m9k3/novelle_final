import type { Metadata } from 'next';
import { getSiteSettings } from '@/lib/data/public';
import { staticPageMetadata } from '@/lib/seo/metadata';

/** S-03: title, description, social image and indexing from /admin/seo, with code defaults. */
export async function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('courses', await getSiteSettings());
}

export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
